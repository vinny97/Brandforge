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
  type BusinessResearchRequest,
  type BusinessResearchResult,
} from "./contracts";
import { BusinessResearchError } from "./errors";
import { extractCreativeEvidence } from "./creative-evidence-extractor";
import { persistFirstPartyKnowledge } from "./first-party-knowledge";
// source-priority is used by synthesis; deep-scan offerings never overwrite CONFIRMED.

const scanVersion = "business-research-v3";
const pageSelectionVersion = "business-type-pages-v2";

const FIRECRAWL_FALLBACK_CODES = new Set([
  "FIRECRAWL_TIMEOUT",
  "FIRECRAWL_UNAVAILABLE",
  "FIRECRAWL_RATE_LIMITED",
  "FIRECRAWL_QUOTA_EXCEEDED",
  "FIRECRAWL_INVALID_RESPONSE",
]);

async function runScanWithCrawlerFallback(
  providerName: BusinessResearchProviderName,
  mode: "FAST_SCAN" | "DEEP_SCAN",
  request: BusinessResearchRequest,
): Promise<BusinessResearchResult> {
  const provider = getBusinessResearchProvider(providerName);
  try {
    return mode === "FAST_SCAN"
      ? await provider.runFastScan(request)
      : await provider.runDeepScan(request);
  } catch (error) {
    if (
      providerName === "FIRECRAWL" &&
      error instanceof BusinessResearchError &&
      FIRECRAWL_FALLBACK_CODES.has(error.code)
    ) {
      const fallback = getBusinessResearchProvider("LEGACY_ANALYZER");
      const result =
        mode === "FAST_SCAN"
          ? await fallback.runFastScan(request)
          : await fallback.runDeepScan(request);
      return {
        ...result,
        warnings: [
          ...result.warnings,
          `FIRECRAWL_FALLBACK_LEGACY_ANALYZER:${error.code}`,
        ],
      };
    }
    throw error;
  }
}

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
    // Evidence layer from Firecrawl schema JSON (homepage-first).
    firecrawlStructuredFacts: result.firecrawlStructuredFacts ?? null,
    creativeEvidence: summarizeCreativeEvidence(result),
    specialisedIntelligence: result.specialisedIntelligence
      ? {
          kind: result.specialisedIntelligence.kind,
          summary: result.specialisedIntelligence.summary,
          ecommerceProductCount:
            result.specialisedIntelligence.ecommerce?.products.length ?? 0,
          saasFeatureCount:
            result.specialisedIntelligence.saas?.features.length ?? 0,
          saasPricingPlanCount:
            result.specialisedIntelligence.saas?.pricingPlans.length ?? 0,
          localServiceCount:
            result.specialisedIntelligence.local?.services.length ?? 0,
        }
      : null,
  };
}

function summarizeCreativeEvidence(result: BusinessResearchResult) {
  const pack = extractCreativeEvidence(result);
  return {
    total: pack.items.length,
    safeForContent: pack.safeForContentCount,
    byType: Object.fromEntries(
      Object.entries(pack.byType).map(([type, items]) => [
        type,
        items?.length ?? 0,
      ]),
    ),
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
  if (/(?:x\.com|twitter\.com)/i.test(url)) return "X";
  if (/pinterest\./i.test(url)) return "PINTEREST";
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
      const { dispatchGenerationJob } =
        await import("@/lib/jobs/dispatch-generation-job");
      await dispatchGenerationJob({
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
      const result = await runScanWithCrawlerFallback(
        domainProviderFromPersistence(run.provider),
        "FAST_SCAN",
        request,
      );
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
      const nowIso = new Date().toISOString();
      const { data: synthesisJob, error: synthesisJobError } =
        await this.database
          .from("generation_jobs")
          .insert({
            workspace_id: run.workspace_id,
            brand_id: run.brand_id,
            job_type: "BUSINESS_PROFILE_SYNTHESIS",
            status: "PROCESSING",
            started_at: nowIso,
            idempotency_key: `business-profile-synthesis:${runId}`,
            input_payload: { runId },
            priority: 34,
          })
          .select("id")
          .single();
      if (synthesisJobError) throw synthesisJobError;

      // Run profile synthesis inline in the same worker invocation to avoid a
      // 30-60s Cloud Tasks queue/cold-start wait during interactive onboarding.
      try {
        const { BusinessProfileSynthesisService } =
          await import("./synthesis-service");
        const synthesisResult = await new BusinessProfileSynthesisService(
          this.database,
        ).process(runId);
        if (synthesisJob?.id) {
          await this.database
            .from("generation_jobs")
            .update({
              status: "SUCCEEDED",
              output_payload: synthesisResult,
              completed_at: new Date().toISOString(),
            })
            .eq("id", synthesisJob.id);
        }
      } catch {
        // Fall back to async queue dispatch if inline synthesis hits a transient error.
        if (synthesisJob?.id) {
          await this.database
            .from("generation_jobs")
            .update({ status: "QUEUED", started_at: null })
            .eq("id", synthesisJob.id);
          const { dispatchGenerationJob } =
            await import("@/lib/jobs/dispatch-generation-job");
          await dispatchGenerationJob({
            jobId: synthesisJob.id,
            jobType: "BUSINESS_PROFILE_SYNTHESIS",
          });
        }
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
    let key = idempotencyKey({
      ...input,
      canonicalUrl,
      scanType: "DEEP_SCAN",
      pageBudget,
      pageSelectionVersion,
      forceVersion: input.forceVersion,
    });
    const existing = await this.database
      .from("business_research_runs")
      .select("id,status,created_at")
      .eq("idempotency_key", key)
      .maybeSingle();
    if (existing.error) throw existing.error;
    if (existing.data && existing.data.status !== "FAILED")
      return { runId: existing.data.id, reused: true };
    if (existing.data?.status === "FAILED") {
      // A terminal failed run must not permanently poison this website's
      // idempotency key. Reuse any newer recovery run already in flight;
      // otherwise create one fresh attempt with its own durable job.
      const recovery = await this.database
        .from("business_research_runs")
        .select("id,status")
        .eq("brand_id", input.brandId)
        .eq("scan_type", "DEEP_SCAN")
        .in("status", ["QUEUED", "RUNNING", "COMPLETED"])
        .gt("created_at", existing.data.created_at)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (recovery.error) throw recovery.error;
      if (recovery.data)
        return { runId: recovery.data.id, reused: true, recovered: true };
      key = idempotencyKey({
        ...input,
        canonicalUrl,
        scanType: "DEEP_SCAN",
        pageBudget,
        pageSelectionVersion,
        forceVersion:
          input.forceVersion ?? `recovery-${new Date().toISOString()}`,
      });
    }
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
      const { dispatchGenerationJob } =
        await import("@/lib/jobs/dispatch-generation-job");
      await dispatchGenerationJob({
        jobId: job.id,
        jobType: "BUSINESS_DEEP_SCAN",
      });
    }
    // Only promote onboarding status when core wizard already finished.
    // Conversion queues deep scan after review while photos/preferences/preview
    // are still ahead — clobbering status to DEEP_SCAN_QUEUED ejects the user.
    await this.promoteDeepScanOnboardingStatus(input.workspaceId, "QUEUED");
    return { runId: run.id, reused: false };
  }

  /**
   * Deep-scan status belongs on post-core enrichment only.
   * When core_completed_at is null (conversion mid-wizard), only timestamps
   * update — wizard status stays REVIEW_REQUIRED / PREVIEW_* / etc.
   */
  private async promoteDeepScanOnboardingStatus(
    workspaceId: string,
    phase: "QUEUED" | "RUNNING" | "COMPLETED" | "FAILED",
  ) {
    const { data: onboarding } = await this.database
      .from("workspace_onboarding")
      .select("status,core_completed_at")
      .eq("workspace_id", workspaceId)
      .maybeSingle();
    const coreDone = Boolean(onboarding?.core_completed_at);
    const postCoreStatus = new Set([
      "CORE_COMPLETE",
      "DEEP_SCAN_QUEUED",
      "DEEP_SCAN_RUNNING",
      "COMPLETE",
    ]);
    const mayOwnStatus =
      coreDone || postCoreStatus.has(String(onboarding?.status ?? ""));

    if (phase === "QUEUED") {
      if (!mayOwnStatus) return;
      await this.database
        .from("workspace_onboarding")
        .update({ status: "DEEP_SCAN_QUEUED" })
        .eq("workspace_id", workspaceId);
      return;
    }

    if (phase === "RUNNING") {
      const patch: Record<string, string> = {
        deep_scan_started_at: new Date().toISOString(),
      };
      if (mayOwnStatus) patch.status = "DEEP_SCAN_RUNNING";
      await this.database
        .from("workspace_onboarding")
        .update(patch)
        .eq("workspace_id", workspaceId);
      return;
    }

    if (phase === "COMPLETED") {
      const patch: Record<string, string> = {
        deep_scan_completed_at: new Date().toISOString(),
      };
      // Post-core enrichment finishes as COMPLETE; mid-wizard only records timestamp.
      if (mayOwnStatus) patch.status = "COMPLETE";
      await this.database
        .from("workspace_onboarding")
        .update(patch)
        .eq("workspace_id", workspaceId);
      return;
    }

    // FAILED: never revoke dashboard once core is done; never hijack conversion.
    if (mayOwnStatus) {
      await this.database
        .from("workspace_onboarding")
        .update({ status: "CORE_COMPLETE" })
        .eq("workspace_id", workspaceId);
    }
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
    await this.promoteDeepScanOnboardingStatus(run.workspace_id, "RUNNING");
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
      const result = await runScanWithCrawlerFallback(
        domainProviderFromPersistence(run.provider),
        "DEEP_SCAN",
        request,
      );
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
      await this.promoteDeepScanOnboardingStatus(run.workspace_id, "COMPLETED");

      // Phase 5: register Firecrawl page monitor for high-value URLs (flag-gated).
      try {
        const { isFirecrawlWebsiteMonitorEnabled } =
          await import("@/lib/config/features");
        if (isFirecrawlWebsiteMonitorEnabled() && result.canonicalUrl) {
          const { setupWebsiteMonitor } =
            await import("@/lib/business-research/website-monitor");
          const { getServerEnvironment } = await import("@/lib/config/env");
          const env = getServerEnvironment();
          const webhookBase =
            env.APP_URL?.replace(/\/$/, "") || "https://brand-forge.co.uk";
          const { data: brandRow } = await this.database
            .from("brands")
            .select("name")
            .eq("id", run.brand_id)
            .maybeSingle();
          await setupWebsiteMonitor({
            database: this.database,
            workspaceId: String(run.workspace_id),
            brandId: String(run.brand_id),
            homepageUrl: result.canonicalUrl,
            businessName: brandRow?.name ?? null,
            candidateUrls:
              result.selectedPageUrls ?? result.pages.map((p) => p.finalUrl),
            webhookBaseUrl: webhookBase,
            scheduleText: "daily",
          });
        }
      } catch (monitorError) {
        // Monitoring must never block deep-scan completion.
        console.warn("website_monitor_setup_failed", {
          brandId: run.brand_id,
          message:
            monitorError instanceof Error
              ? monitorError.message
              : String(monitorError),
        });
      }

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
      // Post-core: keep CORE_COMPLETE. Mid-wizard conversion: leave status alone.
      await this.promoteDeepScanOnboardingStatus(run.workspace_id, "FAILED");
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
      // A verified Firecrawl scan is the second visual source for onboarding.
      // Keep imported files pending until the onboarding source-priority step
      // decides they are needed, but always make those files available there.
      if (isAdaptiveVisualSelectionEnabled() || discoverWebsiteAssets) {
        await importEligibleWebsiteAssets({
          database: this.database,
          workspaceId: String(run.workspace_id),
          brandId: String(run.brand_id),
          assets,
          researchAssets: researchAssets ?? [],
        });
      }
    }
    // First-party creative evidence → brand_facts / proof / fact_evidence.
    // Never overwrites CONFIRMED customer knowledge.
    const firstPartyWarnings: string[] = [];
    try {
      const firstParty = await persistFirstPartyKnowledge({
        database: this.database,
        workspaceId: String(run.workspace_id),
        brandId: String(run.brand_id),
        researchRunId: String(run.id),
        result,
        // Deep scans write full brand_facts; fast scans still enrich evidence.
        writeBrandFacts: true,
      });
      firstPartyWarnings.push(...firstParty.warnings);
    } catch {
      firstPartyWarnings.push("FIRST_PARTY_KNOWLEDGE_PERSIST_FAILED");
    }

    // Propose product/service entities without overwriting customer-confirmed data.
    // Ecommerce / SaaS / local specialised fields enrich price, sku, features, url.
    {
      const { data: existingOfferings } = await this.database
        .from("products_services")
        .select("id,name,type,provenance,price_text,sku,url,features,benefits")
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
      const existingByName = new Map(
        (existingOfferings ?? []).map((item) => [
          item.name.toLowerCase(),
          item,
        ]),
      );

      const specialisedProducts =
        result.specialisedIntelligence?.ecommerce?.products ?? [];
      const specialisedServices =
        result.specialisedIntelligence?.local?.services ?? [];

      type OfferingRow = {
        type: "PRODUCT" | "SERVICE";
        name: string;
        description: string | null;
        url: string | null;
        price_text: string | null;
        sku: string | null;
        features: string[];
        benefits: string[];
      };

      const richOfferings: OfferingRow[] = [
        ...specialisedProducts.map(
          (item) =>
            ({
              type: "PRODUCT" as const,
              name: item.name.slice(0, 120),
              description: item.description,
              url: item.url ?? item.sourceUrl,
              price_text: item.salePrice || item.price,
              sku: item.sku,
              features: item.features.slice(0, 20),
              benefits: item.benefits.slice(0, 20),
            }) satisfies OfferingRow,
        ),
        ...specialisedServices.map(
          (item) =>
            ({
              type: "SERVICE" as const,
              name: item.name.slice(0, 120),
              description: item.description,
              url: item.sourceUrl,
              price_text: item.price,
              sku: null,
              features: [],
              benefits: [],
            }) satisfies OfferingRow,
        ),
        // Fallback generic products/services when specialised path empty.
        ...result.products.map(
          (item) =>
            ({
              type: "PRODUCT" as const,
              name: item.name.slice(0, 120),
              description: item.description,
              url: item.sourceUrl,
              price_text: null,
              sku: null,
              features: [],
              benefits: [],
            }) satisfies OfferingRow,
        ),
        ...result.services.map(
          (item) =>
            ({
              type: "SERVICE" as const,
              name: item.name.slice(0, 120),
              description: item.description,
              url: item.sourceUrl,
              price_text: null,
              sku: null,
              features: [],
              benefits: [],
            }) satisfies OfferingRow,
        ),
      ];

      // Dedupe by name, prefer specialised rows (earlier in list).
      const deduped = new Map<string, OfferingRow>();
      for (const row of richOfferings) {
        const key = row.name.toLowerCase();
        if (!key || protectedNames.has(key)) continue;
        if (!deduped.has(key)) deduped.set(key, row);
      }

      const toInsert: OfferingRow[] = [];
      for (const [key, row] of deduped) {
        const existing = existingByName.get(key);
        if (!existing) {
          toInsert.push(row);
          continue;
        }
        // Enrich INFERRED rows with price/sku/url when missing — never touch CONFIRMED.
        if (String(existing.provenance ?? "") !== "INFERRED") continue;
        const patch: Record<string, unknown> = {};
        if (!existing.price_text && row.price_text)
          patch.price_text = row.price_text;
        if (!existing.sku && row.sku) patch.sku = row.sku;
        if (!existing.url && row.url) patch.url = row.url;
        if (
          (!Array.isArray(existing.features) ||
            existing.features.length === 0) &&
          row.features.length
        )
          patch.features = row.features;
        if (
          (!Array.isArray(existing.benefits) ||
            existing.benefits.length === 0) &&
          row.benefits.length
        )
          patch.benefits = row.benefits;
        if (row.description) patch.description = row.description;
        if (Object.keys(patch).length) {
          await this.database
            .from("products_services")
            .update(patch)
            .eq("id", existing.id);
        }
      }

      if (toInsert.length) {
        await this.database.from("products_services").insert(
          toInsert.slice(0, 40).map((item) => ({
            brand_id: run.brand_id,
            type: item.type,
            name: item.name,
            description: item.description,
            url: item.url,
            price_text: item.price_text,
            sku: item.sku,
            features: item.features,
            benefits: item.benefits,
            provenance: "INFERRED",
          })),
        );
      }

      // SaaS pricing plans / integrations as brand_facts (proposed only).
      const saas = result.specialisedIntelligence?.saas;
      if (saas) {
        const saasFactRows = [
          ...saas.pricingPlans.map((plan) => ({
            brand_id: run.brand_id,
            fact_type: "PRICING_PLAN",
            key: `pricing_plan:${plan.name.toLowerCase().replace(/\s+/g, "_").slice(0, 40)}`,
            value_text: [plan.name, plan.price, plan.billingPeriod]
              .filter(Boolean)
              .join(" — ")
              .slice(0, 500),
            value_json: {
              ...plan,
              sourceScope: "FIRST_PARTY",
            },
            confidence: 0.7,
            approval_status: "INFERRED" as const,
            origin: "INFERRED" as const,
          })),
          ...saas.integrations.slice(0, 20).map((name) => ({
            brand_id: run.brand_id,
            fact_type: "INTEGRATION",
            key: `integration:${name.toLowerCase().replace(/\s+/g, "_").slice(0, 40)}`,
            value_text: name.slice(0, 200),
            value_json: {
              name,
              sourceScope: "FIRST_PARTY",
            },
            confidence: 0.65,
            approval_status: "INFERRED" as const,
            origin: "INFERRED" as const,
          })),
          ...(saas.jobToBeDone
            ? [
                {
                  brand_id: run.brand_id,
                  fact_type: "JOB_TO_BE_DONE",
                  key: "job_to_be_done:primary",
                  value_text: saas.jobToBeDone.slice(0, 500),
                  value_json: {
                    value: saas.jobToBeDone,
                    sourceScope: "FIRST_PARTY",
                  },
                  confidence: 0.6,
                  approval_status: "INFERRED" as const,
                  origin: "INFERRED" as const,
                },
              ]
            : []),
        ];
        if (saasFactRows.length) {
          try {
            const keys = saasFactRows.map((row) => row.key);
            const { data: existingFacts } = await this.database
              .from("brand_facts")
              .select("key,approval_status")
              .eq("brand_id", run.brand_id)
              .in("key", keys);
            const protectedKeys = new Set(
              (existingFacts ?? [])
                .filter((row) =>
                  ["CONFIRMED", "REJECTED"].includes(
                    String(row.approval_status ?? ""),
                  ),
                )
                .map((row) => row.key),
            );
            const writable = saasFactRows.filter(
              (row) => !protectedKeys.has(row.key),
            );
            if (writable.length) {
              await this.database
                .from("brand_facts")
                .upsert(writable, { onConflict: "brand_id,fact_type,key" });
            }
          } catch {
            firstPartyWarnings.push("SAAS_FACTS_UPSERT_FAILED");
          }
        }
      }

      // Local hours / booking / service areas as brand_facts.
      const local = result.specialisedIntelligence?.local;
      if (local) {
        const localFactRows = [
          ...local.openingHours.slice(0, 10).map((hours, index) => ({
            brand_id: run.brand_id,
            fact_type: "OPENING_HOURS",
            key: `opening_hours:${index}`,
            value_text: hours.slice(0, 200),
            value_json: { value: hours, sourceScope: "FIRST_PARTY" },
            confidence: 0.6,
            approval_status: "INFERRED" as const,
            origin: "INFERRED" as const,
          })),
          ...local.serviceAreas.slice(0, 12).map((area) => ({
            brand_id: run.brand_id,
            fact_type: "SERVICE_AREA",
            key: `service_area:${area.toLowerCase().replace(/\s+/g, "_").slice(0, 40)}`,
            value_text: area.slice(0, 200),
            value_json: { value: area, sourceScope: "FIRST_PARTY" },
            confidence: 0.65,
            approval_status: "INFERRED" as const,
            origin: "INFERRED" as const,
          })),
          ...local.bookingLinks.slice(0, 5).map((link, index) => ({
            brand_id: run.brand_id,
            fact_type: "BOOKING_LINK",
            key: `booking_link:${index}`,
            value_text: link.slice(0, 300),
            value_json: { url: link, sourceScope: "FIRST_PARTY" },
            confidence: 0.7,
            approval_status: "INFERRED" as const,
            origin: "INFERRED" as const,
          })),
        ];
        if (localFactRows.length) {
          try {
            const keys = localFactRows.map((row) => row.key);
            const { data: existingFacts } = await this.database
              .from("brand_facts")
              .select("key,approval_status")
              .eq("brand_id", run.brand_id)
              .in("key", keys);
            const protectedKeys = new Set(
              (existingFacts ?? [])
                .filter((row) =>
                  ["CONFIRMED", "REJECTED"].includes(
                    String(row.approval_status ?? ""),
                  ),
                )
                .map((row) => row.key),
            );
            const writable = localFactRows.filter(
              (row) => !protectedKeys.has(row.key),
            );
            if (writable.length) {
              await this.database
                .from("brand_facts")
                .upsert(writable, { onConflict: "brand_id,fact_type,key" });
            }
          } catch {
            firstPartyWarnings.push("LOCAL_FACTS_UPSERT_FAILED");
          }
        }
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
    return [
      ...stored.warnings,
      ...classificationWarnings,
      ...firstPartyWarnings,
    ];
  }
}
