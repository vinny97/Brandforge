import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  isCreativeIntelligenceEnabled,
  isFirecrawlCompetitorDiscoveryEnabled,
  isFirecrawlExternalMonitorEnabled,
  isFirecrawlWebsiteMonitorEnabled,
  isInstagramHarvestEnabled,
} from "@/lib/config/features";

/**
 * Non-blocking intelligence work after subscription + mode selection.
 * Must never delay dashboard entry.
 */
export async function startPostPaymentOnboardingJobs(input: {
  database: SupabaseClient;
  workspaceId: string;
  brandId: string;
  userId: string;
}) {
  const tasks: Array<Promise<unknown>> = [];

  // Competitor discovery → Meta enrichment (when CI + Firecrawl competitor flags on).
  if (isCreativeIntelligenceEnabled()) {
    tasks.push(
      (async () => {
        try {
          const { data: brand } = await input.database
            .from("brands")
            .select(
              "name,industry,business_type,short_description,website_url,target_audience",
            )
            .eq("id", input.brandId)
            .maybeSingle();
          if (!brand) return;

          const { data: offerings } = await input.database
            .from("products_services")
            .select("name")
            .eq("brand_id", input.brandId)
            .eq("is_active", true)
            .limit(12);

          const { data: location } = await input.database
            .from("context_locations")
            .select("display_name,country_code,subdivision_code")
            .eq("brand_id", input.brandId)
            .maybeSingle();

          if (isFirecrawlCompetitorDiscoveryEnabled()) {
            const { discoverCompetitorsForBrand } = await import(
              "@/lib/creative-intelligence/discovery/pipeline"
            );
            await discoverCompetitorsForBrand({
              brand: {
                workspaceId: input.workspaceId,
                brandId: input.brandId,
                businessName: String(brand.name ?? "Business"),
                industry: brand.industry,
                businessType: brand.business_type,
                description: brand.short_description,
                websiteUrl: brand.website_url,
                targetAudience: brand.target_audience,
                offerings: (offerings ?? []).map((row) => row.name),
                countryCode: location?.country_code ?? "GB",
                location: location?.display_name ?? null,
                region: location?.subdivision_code ?? null,
              },
              database: input.database,
              runPreflight: true,
            });
          } else {
            // Legacy Meta-trackable suggestions only when Firecrawl competitor path is off.
            const { discoverRankedCompetitors } = await import(
              "@/lib/creative-intelligence/competitor-discovery"
            );
            await discoverRankedCompetitors({
              businessName: String(brand.name ?? "Business"),
              industry: brand.industry,
              businessType: brand.business_type,
              description: brand.short_description,
              websiteUrl: brand.website_url,
              targetAudience: brand.target_audience,
              offerings: (offerings ?? []).map((row) => row.name),
              countryCode: location?.country_code ?? "GB",
              location: location?.display_name ?? null,
              region: location?.subdivision_code ?? null,
              runPreflight: true,
              requireTrackable: true,
              limit: 5,
            });
          }
        } catch (error) {
          console.warn("Post-pay competitor discovery failed", {
            brandId: input.brandId,
            reason: error instanceof Error ? error.message : "UNKNOWN",
          });
        }
      })(),
    );
  }

  // Website change monitoring (Firecrawl /monitor) when flagged.
  if (isFirecrawlWebsiteMonitorEnabled()) {
    tasks.push(
      (async () => {
        try {
          const { data: brand } = await input.database
            .from("brands")
            .select("name,website_url")
            .eq("id", input.brandId)
            .maybeSingle();
          if (!brand?.website_url) return;
          const { data: sources } = await input.database
            .from("brand_sources")
            .select("source_url")
            .eq("brand_id", input.brandId)
            .order("fetched_at", { ascending: false })
            .limit(20);
          const { setupWebsiteMonitor } = await import(
            "@/lib/business-research/website-monitor"
          );
          const { getServerEnvironment } = await import("@/lib/config/env");
          const env = getServerEnvironment();
          const webhookBase =
            env.APP_URL?.replace(/\/$/, "") || "https://brand-forge.co.uk";
          await setupWebsiteMonitor({
            database: input.database,
            workspaceId: input.workspaceId,
            brandId: input.brandId,
            homepageUrl: brand.website_url,
            businessName: brand.name,
            candidateUrls: (sources ?? [])
              .map((row) => row.source_url)
              .filter((url): url is string => Boolean(url)),
            webhookBaseUrl: webhookBase,
            scheduleText: "daily",
          });
        } catch (error) {
          console.warn("Post-pay website monitor setup failed", {
            brandId: input.brandId,
            reason: error instanceof Error ? error.message : "UNKNOWN",
          });
        }
      })(),
    );
  }

  // External market search monitors → Opportunity Engine (never customer claims).
  if (isFirecrawlExternalMonitorEnabled()) {
    tasks.push(
      (async () => {
        try {
          const { data: brand } = await input.database
            .from("brands")
            .select(
              "name,industry,business_type,short_description,target_audience",
            )
            .eq("id", input.brandId)
            .maybeSingle();
          if (!brand) return;
          const [{ data: offerings }, { data: location }, { data: classification }] =
            await Promise.all([
              input.database
                .from("products_services")
                .select("name")
                .eq("brand_id", input.brandId)
                .eq("is_active", true)
                .limit(12),
              input.database
                .from("context_locations")
                .select("display_name,country_code,subdivision_code")
                .eq("brand_id", input.brandId)
                .maybeSingle(),
              input.database
                .from("brand_content_classifications")
                .select("business_model")
                .eq("brand_id", input.brandId)
                .maybeSingle(),
            ]);
          const { setupExternalSearchMonitor } = await import(
            "@/lib/business-research/external-monitor"
          );
          const { getServerEnvironment } = await import("@/lib/config/env");
          const env = getServerEnvironment();
          const webhookBase =
            env.APP_URL?.replace(/\/$/, "") || "https://brand-forge.co.uk";
          await setupExternalSearchMonitor({
            database: input.database,
            workspaceId: input.workspaceId,
            brandId: input.brandId,
            brand: {
              businessName: String(brand.name ?? "Business"),
              industry: brand.industry,
              businessType: brand.business_type,
              businessModel:
                typeof classification?.business_model === "string"
                  ? classification.business_model
                  : null,
              description: brand.short_description,
              offerings: (offerings ?? []).map((row) => row.name),
              location: location?.display_name ?? null,
              region: location?.subdivision_code ?? null,
              countryCode: location?.country_code ?? "GB",
              targetAudience: brand.target_audience,
            },
            webhookBaseUrl: webhookBase,
          });
        } catch (error) {
          console.warn("Post-pay external search monitor setup failed", {
            brandId: input.brandId,
            reason: error instanceof Error ? error.message : "UNKNOWN",
          });
        }
      })(),
    );
  }

  // Instagram onboarding harvest: resolve handle, download last 12 posts,
  // analyse last 5 and derive reusable templates. Non-blocking + fail-open.
  if (isInstagramHarvestEnabled()) {
    tasks.push(
      (async () => {
        try {
          const { syncOnboardingInstagram } = await import(
            "@/lib/instagram/onboarding"
          );
          const { data: brand } = await input.database
            .from("brands")
            .select("website_url")
            .eq("id", input.brandId)
            .maybeSingle();
          await syncOnboardingInstagram({
            database: input.database,
            workspaceId: input.workspaceId,
            brandId: input.brandId,
            websiteUrl:
              typeof brand?.website_url === "string"
                ? brand.website_url
                : null,
          });
        } catch (error) {
          console.warn("Post-pay Instagram harvest failed", {
            brandId: input.brandId,
            reason: error instanceof Error ? error.message : "UNKNOWN",
          });
        }
      })(),
    );
  }

  await Promise.allSettled(tasks);
}
