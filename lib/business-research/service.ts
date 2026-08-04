import "server-only";

import { createHash, randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { normaliseWebsiteUrl } from "@/lib/brandforge/url-safety";
import { getBusinessResearchProvider } from "./provider-registry";
import { storeBusinessResearchAssets } from "./private-assets";
import { importEligibleWebsiteAssets } from "./website-assets";
import { publicBusinessProfileUrls } from "./social-profiles";
import {
  isAdaptiveVisualSelectionEnabled,
  isBusinessModelClassificationEnabled,
  isFirecrawlAssetDiscoveryEnabled,
  isVisualFingerprintEnabled,
} from "@/lib/config/features";
import { BusinessClassificationService } from "@/lib/content-intelligence/classification-service";
import { OnboardingFingerprintService } from "@/lib/onboarding/fingerprint-service";
import {
  assertBusinessResearchRequest,
  businessResearchPageBudgets,
  type BusinessResearchProviderName,
  type BusinessResearchResult,
} from "./contracts";
// source-priority is used by synthesis; deep-scan offerings never overwrite CONFIRMED.

const scanVersion = "business-research-v3";
const pageSelectionVersion = "business-type-pages-v2";

function buildResearchResultSummary(result: BusinessResearchResult) {
  return {
    screenshot: Boolean(result.screenshot),
    logos: result.logoCandidates.length,
    images: result.imageCandidates.length,
    socialProfiles: result.socialUrls.length,
    products: result.products.length,
    services: result.services.length,
    businessTypeHint: result.businessTypeHint ?? null,
    selectedPageUrls: result.selectedPageUrls ?? [],
    extractionConfidence:
      result.structuredExtraction?.extractionConfidence ?? null,
    faqs: result.structuredExtraction?.faqs.length ?? 0,
    testimonials: result.structuredExtraction?.testimonials.length ?? 0,
    offers: result.structuredExtraction?.offers.length ?? 0,
    contentOpportunities:
      result.structuredExtraction?.contentOpportunities.length ?? 0,
    offerings: [
      ...result.products
        .slice(0, 20)
        .map((item) => ({ name: item.name, type: "PRODUCT" as const })),
      ...result.services
        .slice(0, 20)
        .map((item) => ({ name: item.name, type: "SERVICE" as const })),
    ],
    structuredExtraction: result.structuredExtraction ?? null,
  };
}

function domainProviderFromPersistence(
  value: string,
): BusinessResearchProviderName {
  return value === "FIRECRAWL" ? "FIRECRAWL" : "LEGACY_ANALYZER";
}

function persistenceProvider(provider: BusinessResearchProviderName) {
  return provider === "FIRECRAWL" ? "FIRECRAWL" : "EXISTING_CRAWLER";
}

function idempotencyKey(input: {
  workspaceId: string;
  brandId: string;
  canonicalUrl: string;
  scanType: string;
  pageBudget: number;
  pageSelectionVersion: string;
  forceVersion?: string;
}) {
  return createHash("sha256")
    .update(
      [
        input.workspaceId,
        input.brandId,
        input.canonicalUrl,
        input.scanType,
        scanVersion,
        input.pageBudget,
        input.pageSelectionVersion,
        input.forceVersion ?? "",
      ].join("|"),
    )
    .digest("hex");
}

function socialPlatform(url: string) {
  if (/instagram\.com/i.test(url)) return "INSTAGRAM";
  if (/facebook\.com/i.test(url)) return "FACEBOOK";
  if (/linkedin\.com/i.test(url)) return "LINKEDIN";
  if (/tiktok\.com/i.test(url)) return "TIKTOK";
  if (/youtube\.com/i.test(url)) return "YOUTUBE";
  if (/google\.com\/maps/i.test(url)) return "GOOGLE";
  return null;
}

export class BusinessResearchService {
  constructor(private readonly database: SupabaseClient) {}

  async startFastScan(input: {
    workspaceId: string;
    brandId: string;
    userId: string;
    requestedUrl: string;
    forceVersion?: string;
    providerOverride?: BusinessResearchProviderName;
  }) {
    const canonicalUrl = normaliseWebsiteUrl(input.requestedUrl);
    const key = idempotencyKey({
      ...input,
      canonicalUrl,
      scanType: "FAST_SCAN",
      pageBudget: businessResearchPageBudgets.FAST_SCAN.default,
      pageSelectionVersion,
      forceVersion: `${input.forceVersion ?? ""}:${input.providerOverride ?? "default"}`,
    });
    const existing = await this.database
      .from("business_research_runs")
      .select("id,status")
      .eq("idempotency_key", key)
      .maybeSingle();
    if (existing.error) throw existing.error;
    if (existing.data)
      return {
        runId: existing.data.id,
        status: existing.data.status,
        reused: true,
      };
    const provider = getBusinessResearchProvider(input.providerOverride);
    const { data: run, error: runError } = await this.database
      .from("business_research_runs")
      .insert({
        id: randomUUID(),
        workspace_id: input.workspaceId,
        brand_id: input.brandId,
        provider: persistenceProvider(provider.name),
        scan_type: "FAST_SCAN",
        idempotency_key: key,
        requested_url: canonicalUrl,
        requested_page_urls: [canonicalUrl],
        pages_requested: businessResearchPageBudgets.FAST_SCAN.default,
        scan_version: scanVersion,
        page_selection_version: pageSelectionVersion,
        created_by_user_id: input.userId,
      })
      .select("id,status")
      .single();
    if (runError) throw runError;
    const { data: job, error: jobError } = await this.database
      .from("generation_jobs")
      .insert({
        workspace_id: input.workspaceId,
        brand_id: input.brandId,
        job_type: "BUSINESS_FAST_SCAN",
        status: "QUEUED",
        idempotency_key: `business-fast-scan:${key}`,
        input_payload: { runId: run.id },
        priority: 35,
      })
      .select("id")
      .single();
    if (jobError) throw jobError;
    if (job?.id) {
      const { dispatchGenerationJobToTrigger } = await import(
        "@/lib/jobs/dispatch-generation-job"
      );
      await dispatchGenerationJobToTrigger({
        jobId: job.id,
        jobType: "BUSINESS_FAST_SCAN",
      });
    }
    await this.database
      .from("workspace_onboarding")
      .update({ status: "FAST_SCAN_QUEUED", brand_id: input.brandId })
      .eq("workspace_id", input.workspaceId);
    return { runId: run.id, status: run.status, reused: false };
  }

  async processFastScan(runId: string) {
    const { data: run, error } = await this.database
      .from("business_research_runs")
      .select("*")
      .eq("id", runId)
      .single();
    if (error) throw error;
    await this.database
      .from("business_research_runs")
      .update({ status: "RUNNING", started_at: new Date().toISOString() })
      .eq("id", runId);
    await this.database
      .from("workspace_onboarding")
      .update({ status: "FAST_SCAN_RUNNING", brand_id: run.brand_id })
      .eq("workspace_id", run.workspace_id);
    try {
      const request = assertBusinessResearchRequest({
        workspaceId: run.workspace_id,
        brandId: run.brand_id,
        requestedUrl: run.requested_url,
        scanType: "FAST_SCAN",
        pageBudget: run.pages_requested,
        scanVersion: run.scan_version ?? scanVersion,
        pageSelectionVersion:
          run.page_selection_version ?? pageSelectionVersion,
        idempotencyKey: run.idempotency_key,
      });
      const result = await getBusinessResearchProvider(
        domainProviderFromPersistence(run.provider),
      ).runFastScan(request);
      const persistenceWarnings = await this.persist(run, result);
      if (isVisualFingerprintEnabled()) {
        try {
          await new OnboardingFingerprintService(this.database).recordQuickScan(
            {
              workspaceId: run.workspace_id,
              brandId: run.brand_id,
              runId,
              colours: result.colours,
              fonts: result.fonts,
            },
          );
        } catch {
          persistenceWarnings.push("VISUAL_FINGERPRINT_RECORDING_FAILED");
        }
      }
      await this.database
        .from("business_research_runs")
        .update({
          status: "COMPLETED",
          canonical_url: result.canonicalUrl,
          pages_processed: result.pagesProcessed,
          provider_credit_usage: result.providerUsage?.credits ?? null,
          provider_cost: result.providerUsage?.cost ?? null,
          warning_codes: [...result.warnings, ...persistenceWarnings].slice(
            0,
            20,
          ),
          result_summary: buildResearchResultSummary(result),
          requested_page_urls: result.selectedPageUrls?.length
            ? result.selectedPageUrls
            : run.requested_page_urls,
          completed_at: new Date().toISOString(),
        })
        .eq("id", runId);
      const { data: synthesisJob, error: synthesisJobError } =
        await this.database
          .from("generation_jobs")
          .insert({
            workspace_id: run.workspace_id,
            brand_id: run.brand_id,
            job_type: "BUSINESS_PROFILE_SYNTHESIS",
            status: "QUEUED",
            idempotency_key: `business-profile-synthesis:${runId}`,
            input_payload: { runId },
            priority: 34,
          })
          .select("id")
          .single();
      if (synthesisJobError) throw synthesisJobError;
      if (synthesisJob?.id) {
        const { dispatchGenerationJobToTrigger } = await import(
          "@/lib/jobs/dispatch-generation-job"
        );
        await dispatchGenerationJobToTrigger({
          jobId: synthesisJob.id,
          jobType: "BUSINESS_PROFILE_SYNTHESIS",
        });
      }
      return { runId, pages: result.pages.length };
    } catch (cause) {
      const code =
        cause && typeof cause === "object" && "code" in cause
          ? String(cause.code)
          : "FIRECRAWL_UNAVAILABLE";
      await this.database
        .from("business_research_runs")
        .update({
          status: "FAILED",
          failure_code: code,
          completed_at: new Date().toISOString(),
        })
        .eq("id", runId);
      await this.database
        .from("workspace_onboarding")
        .update({
          status: "FAILED_RECOVERABLE",
          failure_code: code,
          failure_message:
            "The business scan could not finish. You can continue manually.",
        })
        .eq("workspace_id", run.workspace_id);
      throw cause;
    }
  }

  async startDeepScan(input: {
    workspaceId: string;
    brandId: string;
    userId: string;
    requestedUrl: string;
    forceVersion?: string;
  }) {
    const canonicalUrl = normaliseWebsiteUrl(input.requestedUrl);
    // Adaptive budget: default 10, expand toward 20 only when the brand has
    // multiple confirmed offerings or categories that justify broader coverage.
    const pageBudget = await this.resolveDeepScanPageBudget(input.brandId);
    const key = idempotencyKey({
      ...input,
      canonicalUrl,
      scanType: "DEEP_SCAN",
      pageBudget,
      pageSelectionVersion,
      forceVersion: input.forceVersion,
    });
    const existing = await this.database
      .from("business_research_runs")
      .select("id,status")
      .eq("idempotency_key", key)
      .maybeSingle();
    if (existing.error) throw existing.error;
    if (existing.data) return { runId: existing.data.id, reused: true };
    const provider = getBusinessResearchProvider();
    const { data: run, error } = await this.database
      .from("business_research_runs")
      .insert({
        workspace_id: input.workspaceId,
        brand_id: input.brandId,
        provider: persistenceProvider(provider.name),
        scan_type: "DEEP_SCAN",
        idempotency_key: key,
        requested_url: canonicalUrl,
        requested_page_urls: [canonicalUrl],
        pages_requested: pageBudget,
        scan_version: scanVersion,
        page_selection_version: pageSelectionVersion,
        created_by_user_id: input.userId,
      })
      .select("id")
      .single();
    if (error) throw error;
    const { data: job, error: jobError } = await this.database
      .from("generation_jobs")
      .insert({
        workspace_id: input.workspaceId,
        brand_id: input.brandId,
        job_type: "BUSINESS_DEEP_SCAN",
        status: "QUEUED",
        idempotency_key: `business-deep-scan:${key}`,
        input_payload: { runId: run.id },
        priority: 90,
      })
      .select("id")
      .single();
    if (jobError) throw jobError;
    if (job?.id) {
      const { dispatchGenerationJobToTrigger } = await import(
        "@/lib/jobs/dispatch-generation-job"
      );
      await dispatchGenerationJobToTrigger({
        jobId: job.id,
        jobType: "BUSINESS_DEEP_SCAN",
      });
    }
    await this.database
      .from("workspace_onboarding")
      .update({ status: "DEEP_SCAN_QUEUED" })
      .eq("workspace_id", input.workspaceId);
    return { runId: run.id, reused: false };
  }

  async processDeepScan(runId: string) {
    const { data: run, error } = await this.database
      .from("business_research_runs")
      .select("*")
      .eq("id", runId)
      .single();
    if (error) throw error;
    await this.database
      .from("business_research_runs")
      .update({ status: "RUNNING", started_at: new Date().toISOString() })
      .eq("id", runId);
    await this.database
      .from("workspace_onboarding")
      .update({
        status: "DEEP_SCAN_RUNNING",
        deep_scan_started_at: new Date().toISOString(),
      })
      .eq("workspace_id", run.workspace_id);
    try {
      const request = assertBusinessResearchRequest({
        workspaceId: run.workspace_id,
        brandId: run.brand_id,
        requestedUrl: run.requested_url,
        scanType: "DEEP_SCAN",
        pageBudget: run.pages_requested,
        scanVersion: run.scan_version ?? scanVersion,
        pageSelectionVersion:
          run.page_selection_version ?? pageSelectionVersion,
        idempotencyKey: run.idempotency_key,
      });
      const result = await getBusinessResearchProvider(
        domainProviderFromPersistence(run.provider),
      ).runDeepScan(request);
      const persistenceWarnings = await this.persist(run, result);
      await this.database
        .from("business_research_runs")
        .update({
          status: "COMPLETED",
          canonical_url: result.canonicalUrl,
          pages_processed: result.pagesProcessed,
          provider_credit_usage: result.providerUsage?.credits ?? null,
          provider_cost: result.providerUsage?.cost ?? null,
          warning_codes: [...result.warnings, ...persistenceWarnings].slice(
            0,
            20,
          ),
          result_summary: buildResearchResultSummary(result),
          requested_page_urls: result.selectedPageUrls?.length
            ? result.selectedPageUrls
            : run.requested_page_urls,
          completed_at: new Date().toISOString(),
        })
        .eq("id", runId);
      await this.database
        .from("workspace_onboarding")
        .update({
          status: "COMPLETE",
          deep_scan_completed_at: new Date().toISOString(),
        })
        .eq("workspace_id", run.workspace_id);
      if (
        result.imageCandidates.length ||
        result.products.length ||
        result.services.length ||
        (result.structuredExtraction?.faqs.length ?? 0) > 0
      )
        await this.database.from("notifications").insert({
          workspace_id: run.workspace_id,
          user_id: run.created_by_user_id,
          notification_type: "BUSINESS_DEEP_SCAN_COMPLETED",
          title: "More business details are ready",
          message:
            "BrandForge found additional website details, offerings and assets for you to review.",
          action_url: "/app/brand/assets",
        });
      return { runId, pages: result.pages.length };
    } catch (cause) {
      const code =
        cause && typeof cause === "object" && "code" in cause
          ? String(cause.code)
          : "FIRECRAWL_UNAVAILABLE";
      await this.database
        .from("business_research_runs")
        .update({
          status: "FAILED",
          failure_code: code,
          completed_at: new Date().toISOString(),
        })
        .eq("id", runId);
      // Core onboarding remains complete and dashboard access is never revoked.
      await this.database
        .from("workspace_onboarding")
        .update({ status: "CORE_COMPLETE" })
        .eq("workspace_id", run.workspace_id);
      throw cause;
    }
  }

  /** Default 10; expand only when multi-offering brands need broader coverage. */
  private async resolveDeepScanPageBudget(brandId: string) {
    const defaults = businessResearchPageBudgets.DEEP_SCAN;
    try {
      const [{ count }, { data: brand }] = await Promise.all([
        this.database
          .from("products_services")
          .select("id", { count: "exact", head: true })
          .eq("brand_id", brandId)
          .eq("is_active", true),
        this.database
          .from("brands")
          .select("industry,short_description")
          .eq("id", brandId)
          .maybeSingle(),
      ]);
      const offeringCount = count ?? 0;
      const typeText = [brand?.industry, brand?.short_description]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      const multiCategory =
        offeringCount >= 6 ||
        /saas|platform|marketplace|multi|suite|collection|services? and products?/i.test(
          typeText,
        );
      if (multiCategory)
        return Math.min(defaults.maximum, Math.max(defaults.default, 15));
      if (offeringCount >= 3)
        return Math.min(defaults.maximum, defaults.default + 2);
      return defaults.default;
    } catch {
      return defaults.default;
    }
  }

  private async persist(
    run: Record<string, unknown>,
    result: BusinessResearchResult,
  ) {
    const now = new Date().toISOString();
    const sourceRows = result.pages.map((page) => ({
      brand_id: run.brand_id,
      source_type:
        page.pageType === "product" ? "PRODUCT_PAGE" : "WEBSITE_PAGE",
      source_url: page.finalUrl,
      source_title: page.title,
      extracted_text: (page.markdown ?? "").slice(0, 30_000),
      content_hash: createHash("sha256")
        .update(`${page.finalUrl}\n${page.markdown ?? ""}`)
        .digest("hex"),
      fetched_at: now,
      metadata: {
        description: page.description ?? null,
        headings: page.headings,
        provider: result.provider,
      },
    }));
    if (sourceRows.length) {
      const { error } = await this.database
        .from("brand_sources")
        .upsert(sourceRows, {
          onConflict: "brand_id,source_type,content_hash",
        });
      if (error) throw error;
    }
    const sources = [
      {
        source_type: "WEBSITE",
        source_url: result.canonicalUrl,
        platform: null,
      },
      ...publicBusinessProfileUrls(result.socialUrls).map((source_url) => ({
        source_type: "PUBLIC_SOCIAL",
        source_url,
        platform: socialPlatform(source_url),
      })),
    ];
    const { error: sourceError } = await this.database
      .from("business_source_records")
      .upsert(
        sources.map((source) => ({
          ...source,
          workspace_id: run.workspace_id,
          brand_id: run.brand_id,
          discovered_by_run_id: run.id,
        })),
        { onConflict: "brand_id,source_url" },
      );
    if (sourceError) throw sourceError;
    const discoverWebsiteAssets =
      result.provider === "FIRECRAWL" && isFirecrawlAssetDiscoveryEnabled();
    const candidates = [
      result.screenshot,
      ...result.logoCandidates,
      ...(discoverWebsiteAssets ? result.imageCandidates : []),
    ].filter((asset): asset is NonNullable<typeof asset> => Boolean(asset));
    const stored = await storeBusinessResearchAssets({
      workspaceId: String(run.workspace_id),
      brandId: String(run.brand_id),
      candidates,
    });
    const assets = stored.assets;
    if (assets.length) {
      const { data: researchAssets, error: assetError } = await this.database
        .from("business_research_assets")
        .upsert(
          assets.map((asset) => ({
            workspace_id: run.workspace_id,
            brand_id: run.brand_id,
            research_run_id: run.id,
            candidate_url: asset!.url,
            source_url: asset!.sourceUrl,
            candidate_type: asset!.candidateType,
            confidence: asset!.confidence,
            approval_status: "PENDING",
            page_url: asset!.websiteContext?.pageUrl ?? asset!.sourceUrl,
            page_title: asset!.websiteContext?.pageTitle ?? null,
            alt_text: asset!.websiteContext?.altText ?? null,
            nearby_heading: asset!.websiteContext?.nearbyHeading ?? null,
            nearby_text: asset!.websiteContext?.nearbyText ?? null,
            inferred_asset_type:
              asset!.websiteContext?.inferredAssetType ??
              (asset!.candidateType === "LOGO"
                ? "logo"
                : asset!.candidateType === "SCREENSHOT"
                  ? "product_screenshot"
                  : "unknown"),
            inferred_subjects: asset!.websiteContext?.inferredSubjects ?? [],
            related_product_or_service:
              asset!.websiteContext?.relatedProductOrService ?? null,
            ownership_basis:
              asset!.websiteContext?.ownershipBasis ?? "confirmed_domain",
            source_fingerprint: asset!.sourceFingerprint,
            width: asset!.width ?? null,
            height: asset!.height ?? null,
            mime_type: asset!.mimeType ?? null,
            file_size_bytes: asset!.fileSizeBytes,
            metadata: {
              width: asset!.width,
              height: asset!.height,
              mimeType: asset!.mimeType,
              remote_url: asset!.remoteUrl,
              approval_state: "proposed",
              quality_warning: asset!.qualityWarning ?? null,
            },
          })),
          { onConflict: "research_run_id,candidate_url,candidate_type" },
        )
        .select("id,candidate_url,candidate_type");
      if (assetError) throw assetError;
      if (isAdaptiveVisualSelectionEnabled()) {
        await importEligibleWebsiteAssets({
          database: this.database,
          workspaceId: String(run.workspace_id),
          brandId: String(run.brand_id),
          assets,
          researchAssets: researchAssets ?? [],
        });
      }
    }
    // Propose structured findings without overwriting customer-confirmed data.
    const structured = result.structuredExtraction;
    if (structured) {
      const evidenceRows = [
        ...result.products.slice(0, 20).map((item) => ({
          workspace_id: run.workspace_id,
          brand_id: run.brand_id,
          field_type: "PRODUCT",
          value_json: {
            name: item.name,
            description: item.description,
            sourceUrl: item.sourceUrl,
          },
          source_type: "WEBSITE",
          source_url: item.sourceUrl,
          supporting_text: item.description?.slice(0, 500) ?? null,
          confidence:
            (item.confidenceScore ?? 0) >= 0.7
              ? "HIGH"
              : (item.confidenceScore ?? 0) >= 0.5
                ? "MEDIUM"
                : "LOW",
          confirmation_status: "PROPOSED",
        })),
        ...result.services.slice(0, 20).map((item) => ({
          workspace_id: run.workspace_id,
          brand_id: run.brand_id,
          field_type: "SERVICE",
          value_json: {
            name: item.name,
            description: item.description,
            sourceUrl: item.sourceUrl,
          },
          source_type: "WEBSITE",
          source_url: item.sourceUrl,
          supporting_text: item.description?.slice(0, 500) ?? null,
          confidence: "MEDIUM",
          confirmation_status: "PROPOSED",
        })),
        ...structured.faqs.slice(0, 20).map((item) => ({
          workspace_id: run.workspace_id,
          brand_id: run.brand_id,
          field_type: "FAQ",
          value_json: {
            question: item.question,
            answer: item.answer,
            category: item.category ?? null,
          },
          source_type: "WEBSITE",
          source_url: item.sourceUrl,
          supporting_text: item.answer.slice(0, 500),
          confidence: "MEDIUM",
          confirmation_status: "PROPOSED",
        })),
        ...structured.testimonials.slice(0, 12).map((item) => ({
          workspace_id: run.workspace_id,
          brand_id: run.brand_id,
          field_type: "TESTIMONIAL",
          value_json: {
            quote: item.quote,
            verifiedForMarketingUse: item.verifiedForMarketingUse,
          },
          source_type: "WEBSITE",
          source_url: item.sourceUrl,
          supporting_text: item.quote.slice(0, 500),
          confidence: "LOW",
          confirmation_status: "PROPOSED",
        })),
        ...structured.offers.slice(0, 12).map((item) => ({
          workspace_id: run.workspace_id,
          brand_id: run.brand_id,
          field_type: "OFFER",
          value_json: { value: item.value },
          source_type: "WEBSITE",
          source_url: item.sourceUrl,
          supporting_text: item.value.slice(0, 500),
          confidence: "LOW",
          confirmation_status: "PROPOSED",
        })),
        ...structured.features.slice(0, 15).map((item) => ({
          workspace_id: run.workspace_id,
          brand_id: run.brand_id,
          field_type: "FEATURE",
          value_json: { value: item.value },
          source_type: "WEBSITE",
          source_url: item.sourceUrl,
          supporting_text: item.value.slice(0, 500),
          confidence: "MEDIUM",
          confirmation_status: "PROPOSED",
        })),
        ...structured.benefits.slice(0, 15).map((item) => ({
          workspace_id: run.workspace_id,
          brand_id: run.brand_id,
          field_type: "BENEFIT",
          value_json: { value: item.value },
          source_type: "WEBSITE",
          source_url: item.sourceUrl,
          supporting_text: item.value.slice(0, 500),
          confidence: "MEDIUM",
          confirmation_status: "PROPOSED",
        })),
        ...structured.contentOpportunities.slice(0, 15).map((item) => ({
          workspace_id: run.workspace_id,
          brand_id: run.brand_id,
          field_type: "CONTENT_OPPORTUNITY",
          value_json: {
            title: item.title,
            summary: item.summary,
            opportunityType: item.opportunityType,
            sourceUrls: item.sourceUrls,
            relevanceScore: item.relevanceScore,
          },
          source_type: "WEBSITE",
          source_url: item.sourceUrls[0] ?? result.canonicalUrl,
          supporting_text: item.summary.slice(0, 500),
          confidence: "MEDIUM",
          confirmation_status: "PROPOSED",
        })),
      ];
      if (evidenceRows.length) {
        await this.database.from("business_fact_evidence").insert(evidenceRows);
      }

      const { data: existingOfferings } = await this.database
        .from("products_services")
        .select("name,type,provenance")
        .eq("brand_id", run.brand_id);
      const protectedNames = new Set(
        (existingOfferings ?? [])
          .filter((item) =>
            ["CONFIRMED", "MANUAL", "LEARNED"].includes(
              String(item.provenance ?? ""),
            ),
          )
          .map((item) => item.name.toLowerCase()),
      );
      const existingNames = new Set(
        (existingOfferings ?? []).map((item) => item.name.toLowerCase()),
      );
      const inferredOfferings = [
        ...result.products.map((item) => ({
          type: "PRODUCT" as const,
          name: item.name,
        })),
        ...result.services.map((item) => ({
          type: "SERVICE" as const,
          name: item.name,
        })),
      ].filter(
        (item) =>
          !existingNames.has(item.name.toLowerCase()) &&
          !protectedNames.has(item.name.toLowerCase()),
      );
      if (inferredOfferings.length) {
        await this.database.from("products_services").insert(
          inferredOfferings.slice(0, 30).map((item) => ({
            brand_id: run.brand_id,
            type: item.type,
            name: item.name.slice(0, 120),
            provenance: "INFERRED",
          })),
        );
      }
    }

    const classificationWarnings: string[] = [];
    if (isBusinessModelClassificationEnabled()) {
      try {
        const { data: brand, error: brandError } = await this.database
          .from("brands")
          .select(
            "name,website_url,industry,short_description,detailed_description",
          )
          .eq("id", run.brand_id)
          .eq("workspace_id", run.workspace_id)
          .single();
        if (brandError) throw brandError;
        await new BusinessClassificationService(
          this.database,
        ).proposeFromWebsite({
          workspaceId: String(run.workspace_id),
          brandId: String(run.brand_id),
          brand,
          pages: result.pages.map((page) => ({
            url: page.finalUrl,
            title: page.title,
            content: page.markdown,
          })),
        });
      } catch {
        classificationWarnings.push("BUSINESS_CLASSIFICATION_PROPOSAL_FAILED");
      }
    }
    return [...stored.warnings, ...classificationWarnings];
  }
}
