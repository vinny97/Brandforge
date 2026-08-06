import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { isCreativeIntelligenceEnabled } from "@/lib/config/features";
import { isFirecrawlCompetitorDiscoveryEnabled } from "@/lib/config/features";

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

  await Promise.allSettled(tasks);
}
