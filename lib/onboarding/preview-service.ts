import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { buildPreviewContent, rankPreviewItems } from "./preview-content";
import { relationOne } from "@/lib/supabase/relations";
import { SupabaseAssetStorage } from "@/lib/storage/supabase";
import {
  isContentSeasonalIntelligenceEnabled,
  isConversionOnboardingV1Enabled,
  isOnboardingProgressiveResultsEnabled,
  isPreviewPostRankingEnabled,
} from "@/lib/config/features";
import { loadAdaptiveIdeasContext } from "@/lib/ideas/ideas-service";
import { persistOnboardingPlannedConcepts } from "@/lib/onboarding/conversion/planned-concepts";
import {
  expandToPlannedConceptCount,
  nextReplacementCandidate,
} from "@/lib/onboarding/conversion/first-week-strategy";
import { evaluateOnboardingPreviewQuality } from "@/lib/onboarding/conversion/quality-gate";
import { seedOnboardingActivationCalendar } from "@/lib/onboarding/conversion/activation";
import {
  loadOnboardingPatternCues,
  patternCuesToInstructions,
} from "@/lib/onboarding/conversion/pattern-context";
import {
  conversionFunnelEvents,
  mapOnboardingAnalyticsEventName,
  recordConversionFunnelEvent,
} from "@/lib/onboarding/conversion/analytics";
import {
  evaluateBusinessContentReadiness,
  evaluateTargetedResearchReadiness,
} from "@/lib/business-research/content-readiness";
import type { WebsiteContentOpportunity } from "@/lib/business-research/structured-extraction";
import { researchOpportunitiesFromSummaries } from "@/lib/content/autopilot-evidence";
import { meaningfulOfferingCandidates } from "@/lib/business-research/synthesis";
import {
  FREE_PREVIEW_RENDER_COUNT,
  freePreviewReady,
} from "@/lib/onboarding/conversion/free-preview-policy";
import {
  analyseOnboardingInstagramVisuals,
  instagramContentIdeaHints,
  instagramVisualCueInstruction,
} from "@/lib/onboarding/instagram-visual-analysis";
import { syncOnboardingInstagram } from "@/lib/instagram/onboarding";

type ResearchRunForPreview = {
  id: string;
  status: string;
  scan_type: string;
  provider: string;
  pages_processed: number | null;
  result_summary: unknown;
  completed_at: string | null;
};

function objectValue(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : null;
}

function numberValue(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function researchSignals(run: ResearchRunForPreview | null) {
  const summary = objectValue(run?.result_summary);
  const creativeEvidence = objectValue(summary?.creativeEvidence);
  // Onboarding and Autopilot share the same safety parser. Inferred offers,
  // testimonials and proof claims are excluded until explicitly confirmed.
  const contentOpportunities: WebsiteContentOpportunity[] = run
    ? researchOpportunitiesFromSummaries([run])
    : [];
  return {
    safeCreativeEvidenceCount:
      numberValue(creativeEvidence?.safeForContent) ?? 0,
    contentOpportunities,
    extractionConfidence: numberValue(summary?.extractionConfidence),
  };
}

const audienceFocusLabels: Record<string, string> = {
  NEW_CUSTOMERS: "people discovering the business for the first time",
  REGULARS: "existing customers who should return",
  GROUPS_AND_OCCASIONS: "groups, celebrations and special occasions",
  DECISION_MAKERS: "the person choosing or booking for others",
};

function prioritiseOffering(
  offerings: string[],
  primaryOffer: string | null | undefined,
) {
  const selected = primaryOffer?.trim();
  if (!selected) return offerings;
  const selectedLower = selected.toLocaleLowerCase();
  const match = offerings.find(
    (offering) => offering.toLocaleLowerCase() === selectedLower,
  );
  return match
    ? [match, ...offerings.filter((offering) => offering !== match)]
    : [selected, ...offerings];
}

export class OnboardingPreviewService {
  constructor(private readonly database: SupabaseClient) {}

  /**
   * Backend vertical intelligence for onboarding previews: seasonal, sports
   * and weather hints that make first-week previews reflect the real business
   * (festive specials in December, matchdays for sports bars, and so on).
   * Fails safe: flag off, load failure, or no hints all yield undefined and
   * the classic evidence-only plan is used.
   */
  private async loadSeasonalPreviewHints(
    workspaceId: string,
    brandId: string,
  ): Promise<string[] | undefined> {
    if (!isContentSeasonalIntelligenceEnabled()) return undefined;
    try {
      const context = await loadAdaptiveIdeasContext({
        database: this.database,
        workspaceId,
        brandId,
      });
      const hints = [...context.seasonalTriggers, ...context.sportsTriggers];
      return hints.length ? hints.slice(0, 3) : undefined;
    } catch (error) {
      console.warn(
        "Seasonal preview hints unavailable; continuing without them",
        {
          brandId,
          error: error instanceof Error ? error.message : String(error),
        },
      );
      return undefined;
    }
  }

  async prepare(input: {
    runId: string;
    workspaceId: string;
    brandId: string;
  }) {
    const [
      { data: existing, error: existingError },
      { data: brand, error: brandError },
      { data: offerings, error: offeringsError },
      { data: sources, error: sourcesError },
      { data: onboarding, error: onboardingLookupError },
      { data: preferredRun, error: preferredRunError },
      { data: completedRuns, error: completedRunsError },
      { data: latestDeepRun, error: latestDeepRunError },
    ] = await Promise.all([
      this.database
        .from("onboarding_preview_batches")
        .select("id,status")
        .eq("brand_id", input.brandId)
        .eq("version", 1)
        .maybeSingle(),
      this.database
        .from("brands")
        .select(
          "name,website_url,short_description,target_audience,business_type,industry,default_call_to_action,confirmed_at",
        )
        .eq("id", input.brandId)
        .single(),
      this.database
        .from("products_services")
        .select("name")
        .eq("brand_id", input.brandId)
        .eq("is_active", true)
        .limit(12),
      this.database
        .from("brand_sources")
        .select("id,source_url")
        .eq("brand_id", input.brandId)
        .order("fetched_at", { ascending: false })
        .limit(12),
      this.database
        .from("workspace_onboarding")
        .select(
          "owner_user_id,main_goal_preference,primary_offer_preference,audience_focus_preference,notes_preference",
        )
        .eq("workspace_id", input.workspaceId)
        .maybeSingle(),
      this.database
        .from("business_research_runs")
        .select(
          "id,status,scan_type,provider,pages_processed,result_summary,completed_at",
        )
        .eq("id", input.runId)
        .eq("brand_id", input.brandId)
        .maybeSingle(),
      this.database
        .from("business_research_runs")
        .select(
          "id,status,scan_type,provider,pages_processed,result_summary,completed_at",
        )
        .eq("brand_id", input.brandId)
        .eq("status", "COMPLETED")
        .in("scan_type", ["FAST_SCAN", "DEEP_SCAN"])
        .order("completed_at", { ascending: false })
        .limit(5),
      this.database
        .from("business_research_runs")
        .select(
          "id,status,scan_type,provider,pages_processed,result_summary,completed_at",
        )
        .eq("brand_id", input.brandId)
        .eq("scan_type", "DEEP_SCAN")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);
    if (
      existingError ||
      brandError ||
      offeringsError ||
      sourcesError ||
      onboardingLookupError ||
      preferredRunError ||
      completedRunsError ||
      latestDeepRunError
    )
      throw (
        existingError ??
        brandError ??
        offeringsError ??
        sourcesError ??
        onboardingLookupError ??
        preferredRunError ??
        completedRunsError ??
        latestDeepRunError
      );

    // If a deep scan is actively queued or running for this website, wait for
    // richer evidence instead of building from an older fast scan. If the deep
    // scan FAILED (after auto-recovery), fall through to completed fast-scan
    // evidence so the customer is never permanently deadlocked.
    if (
      brand?.website_url &&
      latestDeepRun &&
      (latestDeepRun.status === "QUEUED" || latestDeepRun.status === "RUNNING")
    ) {
      return {
        batchId: existing?.id ?? null,
        reused: Boolean(existing),
        brandReady: false,
        deferred: true,
        readinessReasons: ["DEEP_RESEARCH_PENDING"],
        readinessMissing: ["completed deep website research"],
        needsQuickCheck: false,
        quickCheckFields: [] as string[],
        readinessConfidence: 0,
      };
    }

    const cleanedOfferings = meaningfulOfferingCandidates(
      (offerings ?? []).map((offering) => offering.name),
    );
    const primaryOffer = onboarding?.primary_offer_preference?.trim() || null;
    const prioritisedOfferings = prioritiseOffering(
      cleanedOfferings,
      primaryOffer,
    );
    const audienceFocus = onboarding?.audience_focus_preference?.trim() || null;
    const audienceLabel = audienceFocus
      ? (audienceFocusLabels[audienceFocus] ?? audienceFocus)
      : null;
    const runCandidates = [
      ...((completedRuns ?? []) as ResearchRunForPreview[]),
      ...(latestDeepRun ? [latestDeepRun as ResearchRunForPreview] : []),
      ...(preferredRun ? [preferredRun as ResearchRunForPreview] : []),
    ]
      .filter(
        (run, index, rows) =>
          rows.findIndex((candidate) => candidate.id === run.id) === index,
      )
      .sort((left, right) => {
        const deepDifference =
          Number(right.scan_type === "DEEP_SCAN") -
          Number(left.scan_type === "DEEP_SCAN");
        if (deepDifference) return deepDifference;
        return (right.pages_processed ?? 0) - (left.pages_processed ?? 0);
      });
    // Prefer the richest completed pack. A newly queued deep scan must never
    // displace the completed targeted scan that is already safe to use.
    const researchRun =
      runCandidates.find((candidate) => {
        const signals = researchSignals(candidate);
        return evaluateTargetedResearchReadiness({
          status: candidate.status,
          pagesProcessed: candidate.pages_processed,
          safeCreativeEvidenceCount: signals.safeCreativeEvidenceCount,
          contentOpportunityCount: signals.contentOpportunities.length,
          offeringCount: cleanedOfferings.length,
          extractionConfidence: signals.extractionConfidence,
        }).ready;
      }) ?? null;
    const research = researchSignals(researchRun);

    // Shared classifier: confirmed → high-confidence stored → derive from profile.
    const { data: classification } = await this.database
      .from("brand_content_classifications")
      .select("business_model,business_model_confidence,customer_confirmed")
      .eq("brand_id", input.brandId)
      .maybeSingle();
    const { resolveBusinessModelForPreview } =
      await import("@/lib/onboarding/preview-content");
    const resolvedModel = resolveBusinessModelForPreview({
      name: brand.name,
      businessType: brand.business_type,
      industry: brand.industry,
      description: brand.short_description,
      storedModel:
        classification?.business_model &&
        typeof classification.business_model === "string"
          ? (classification.business_model as import("@/lib/content-intelligence/types").BusinessModel)
          : null,
      storedConfidence:
        typeof classification?.business_model_confidence === "number"
          ? classification.business_model_confidence
          : null,
      customerConfirmed: Boolean(classification?.customer_confirmed),
    });

    // Do not generate onboarding posts unless we actually understand the business.
    const readiness = evaluateBusinessContentReadiness({
      name: brand.name,
      shortDescription: brand.short_description,
      // Audience inference was removed from conversion onboarding because weak
      // scan guesses produced visibly wrong customer segments.
      targetAudience: null,
      industry: brand.industry,
      businessType: brand.business_type,
      businessModel:
        typeof classification?.business_model === "string"
          ? classification.business_model
          : resolvedModel,
      offerings: prioritisedOfferings,
      evidencePageCount: researchRun?.pages_processed ?? 0,
      extractionConfidence: research.extractionConfidence,
      safeCreativeEvidenceCount: research.safeCreativeEvidenceCount,
      contentOpportunityCount: research.contentOpportunities.length,
      researchStatus: researchRun?.status ?? null,
      profileConfirmed: Boolean(brand.confirmed_at),
      requireCompletedTargetedResearch: Boolean(brand.website_url),
      // Audience guesses are not part of conversion onboarding.
      requireAudience: false,
      // Onboarding always has stock / AI supporting-image routes.
      hasSafeVisualRoute: true,
    });

    // Do not create a generic batch and do not dispatch Trigger.dev until the
    // customer-confirmed profile and targeted evidence pack are both ready.
    if (!readiness.ready) {
      console.info(
        "Onboarding preview deferred until evidence is content-ready",
        {
          brandId: input.brandId,
          requestedRunId: input.runId,
          selectedRunId: researchRun?.id ?? null,
          reasons: readiness.reasons,
          missing: readiness.missing,
        },
      );
      return {
        batchId: existing?.id ?? null,
        reused: Boolean(existing),
        brandReady: false,
        deferred: true,
        readinessReasons: readiness.reasons,
        readinessMissing: readiness.missing,
        needsQuickCheck: readiness.needsQuickCheck,
        quickCheckFields: readiness.quickCheckFields,
        readinessConfidence: readiness.confidence,
      };
    }

    await this.database
      .from("workspace_onboarding")
      .update({ status: "CREATING_CONTENT_PLAN", brand_id: input.brandId })
      .eq("workspace_id", input.workspaceId);
    const evidenceIds = (sources ?? []).map((source) => source.id);
    const sourceIdByUrl = new Map(
      (sources ?? [])
        .filter((source) => source.source_url)
        .map((source) => [String(source.source_url), source.id] as const),
    );
    // Always include locked teaser items (7–10) for the conversion preview grid.
    const seasonalHints = await this.loadSeasonalPreviewHints(
      input.workspaceId,
      input.brandId,
    );
    const { data: igPlanSource } = await this.database
      .from("brand_sources")
      .select("metadata")
      .eq("brand_id", input.brandId)
      .eq("source_type", "SOCIAL_PROFILE")
      .ilike("source_url", "%instagram.com%")
      .order("fetched_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const instagramIdeaHints = instagramContentIdeaHints(
      (igPlanSource?.metadata as Record<string, unknown> | null)
        ?.onboardingVisualAnalysis,
    );
    const combinedHints = [...instagramIdeaHints, ...(seasonalHints ?? [])].slice(0, 6);
    const { data: socialProfileRows } = await this.database
      .from("brand_sources")
      .select("source_url")
      .eq("brand_id", input.brandId)
      .eq("source_type", "SOCIAL_PROFILE")
      .limit(12);
    const { extractDetectedPlatformsFromUrls } = await import(
      "@/lib/onboarding/intelligent-router"
    );
    const detectedPlatforms = extractDetectedPlatformsFromUrls(
      (socialProfileRows ?? []).map((row) => row.source_url),
    );

    const builtPlan = buildPreviewContent({
      name: brand.name,
      shortDescription: brand.short_description,
      targetAudience: audienceLabel,
      businessType: brand.business_type,
      industry: brand.industry,
      businessModel: resolvedModel,
      offerings: prioritisedOfferings,
      cta: brand.default_call_to_action,
      includeLocked: true,
      contentOpportunities: research.contentOpportunities,
      primaryOffer,
      seasonalHints: combinedHints,
      detectedPlatforms,
    });
    const previewItems = builtPlan.items;
    const plan = isPreviewPostRankingEnabled()
      ? rankPreviewItems(previewItems)
      : previewItems.map((item, index) => ({
          ...item,
          previewRank: index + 1,
        }));
    const batch = existing
      ? { id: existing.id }
      : await this.database
          .from("onboarding_preview_batches")
          .insert({
            workspace_id: input.workspaceId,
            brand_id: input.brandId,
            research_run_id: researchRun?.id ?? input.runId,
            business_type: builtPlan.businessType,
            source_evidence_ids: evidenceIds,
          })
          .select("id")
          .single()
          .then(({ data, error }) => {
            if (error || !data)
              throw error ?? new Error("Preview batch was not created.");
            return data;
          });
    const { error: itemError } = await this.database
      .from("onboarding_preview_items")
      .upsert(
        plan.map((item) => {
          const matchedEvidenceIds = (item.sourceUrls ?? [])
            .map((url) => sourceIdByUrl.get(url))
            .filter((id): id is string => Boolean(id));
          return {
            batch_id: batch.id,
            item_key: item.itemKey,
            platform: item.platform,
            format: item.format,
            objective: item.objective,
            content_pillar: item.contentPillar,
            topic: item.topic,
            headline: item.headline,
            caption: item.caption,
            cta: item.cta,
            rationale: item.rationale,
            recommended_day: item.recommendedDay,
            template_key: item.templateKey,
            preview_score: item.previewScore,
            preview_rank: item.previewRank,
            access_state: item.accessState,
            generation_status: "COPY_READY",
            source_evidence_ids: matchedEvidenceIds.length
              ? matchedEvidenceIds
              : evidenceIds,
          };
        }),
        { onConflict: "batch_id,item_key" },
      );
    if (itemError) throw itemError;

    // Persist full plan as lightweight concepts (truthful "planned ideas").
    try {
      const freeKeys = new Set(
        plan
          .filter((item) => item.accessState === "FREE_PREVIEW")
          .map((item) => item.itemKey),
      );
      // ~3 free + 7–10 locked teaser posts (expand to 12 planned concepts).
      const fullPlan = expandToPlannedConceptCount(builtPlan.items, 12);
      await persistOnboardingPlannedConcepts({
        database: this.database,
        workspaceId: input.workspaceId,
        brandId: input.brandId,
        batchId: batch.id,
        items: fullPlan,
        freeItemKeys: freeKeys,
      });
    } catch (error) {
      console.warn("Onboarding planned concepts were not persisted", {
        batchId: batch.id,
        reason: error instanceof Error ? error.message : "UNKNOWN",
      });
    }

    await this.recordEvent(
      input.workspaceId,
      input.brandId,
      "content_plan_created",
      {
        batch_id: batch.id,
        item_count: plan.length,
        business_type: builtPlan.businessType,
        business_model: builtPlan.businessModel,
        free_visual_formats: plan
          .filter((item) => item.accessState === "FREE_PREVIEW")
          .map((item) => item.creativeFormat)
          .filter(Boolean),
      },
    );
    await recordConversionFunnelEvent(this.database, {
      workspaceId: input.workspaceId,
      brandId: input.brandId,
      eventName: conversionFunnelEvents.CONTENT_PLAN_CREATED,
      metadata: { batch_id: batch.id, item_count: plan.length },
    });
    // Opt-in and fail-open: public Instagram style cues should be available
    // before previews are materialised, but must never block a result.
    let instagramHarvestSynced = false;
    try {
      instagramHarvestSynced = Boolean(
        await syncOnboardingInstagram({
          database: this.database,
          workspaceId: input.workspaceId,
          brandId: input.brandId,
          timeoutMs: 45_000,
        }),
      );
    } catch (error) {
      console.warn("Onboarding Instaloader sync was unavailable", {
        brandId: input.brandId,
        reason: error instanceof Error ? error.message : "UNKNOWN",
      });
    }
    try {
      // Legacy Firecrawl/Graph fallback only when Instaloader did not already
      // download and analyse the profile's recent posts.
      if (!instagramHarvestSynced) {
        await analyseOnboardingInstagramVisuals({
          database: this.database,
          brandId: input.brandId,
          workspaceId: input.workspaceId,
        });
      }
    } catch (error) {
      console.warn("Onboarding Instagram visual analysis was unavailable", {
        brandId: input.brandId,
        reason: error instanceof Error ? error.message : "UNKNOWN",
      });
    }

    const shouldMaterialize =
      readiness.ready &&
      (isOnboardingProgressiveResultsEnabled() ||
        isConversionOnboardingV1Enabled());
    if (shouldMaterialize && onboarding?.owner_user_id) {
      try {
        await this.database
          .from("workspace_onboarding")
          .update({
            status: "GENERATING_PREVIEW_POSTS",
            brand_id: input.brandId,
          })
          .eq("workspace_id", input.workspaceId);
        await this.materializePreviewItems({
          batchId: batch.id,
          workspaceId: input.workspaceId,
          brandId: input.brandId,
          userId: onboarding.owner_user_id,
          accessStates: ["FREE_PREVIEW"],
        });
        await this.recordEvent(
          input.workspaceId,
          input.brandId,
          "preview_generation_started",
          { batch_id: batch.id, count: FREE_PREVIEW_RENDER_COUNT },
        );
        await recordConversionFunnelEvent(this.database, {
          workspaceId: input.workspaceId,
          brandId: input.brandId,
          eventName: conversionFunnelEvents.PREVIEW_GENERATION_STARTED,
          metadata: { batch_id: batch.id, count: FREE_PREVIEW_RENDER_COUNT },
        });
      } catch (error) {
        // A render queue delay never invalidates the useful content plan.
        console.warn("Onboarding preview renders could not be queued", {
          batchId: batch.id,
          reason: error instanceof Error ? error.name : "UNKNOWN",
        });
      }
    } else if (!readiness.ready) {
      console.warn("Onboarding preview generation skipped — brand not ready", {
        brandId: input.brandId,
        reasons: readiness.reasons,
        missing: readiness.missing,
        needsQuickCheck: readiness.needsQuickCheck,
      });
      await this.recordEvent(
        input.workspaceId,
        input.brandId,
        "content_plan_created",
        {
          batch_id: batch.id,
          skipped_generation: true,
          readiness_reasons: readiness.reasons,
          readiness_missing: readiness.missing,
          quick_check_fields: readiness.quickCheckFields,
        },
      );
    }

    const { error: batchError } = await this.database
      .from("onboarding_preview_batches")
      .update({ status: "READY" })
      .eq("id", batch.id);
    if (batchError) throw batchError;

    // Conversion path: stay on GENERATING only when we actually queued renders.
    // Weak brand profile: do not pretend previews are generating.
    const nextStatus =
      isConversionOnboardingV1Enabled() && shouldMaterialize
        ? "GENERATING_PREVIEW_POSTS"
        : "PREVIEW_READY";
    const { error: onboardingError } = await this.database
      .from("workspace_onboarding")
      .update({ status: nextStatus, brand_id: input.brandId })
      .eq("workspace_id", input.workspaceId);
    if (onboardingError) throw onboardingError;
    if (nextStatus === "PREVIEW_READY") {
      await this.recordEvent(
        input.workspaceId,
        input.brandId,
        "preview_ready",
        {
          batch_id: batch.id,
          item_count: plan.length,
          generation_skipped: !shouldMaterialize,
        },
      );
    }
    return {
      batchId: batch.id,
      reused: Boolean(existing),
      brandReady: readiness.ready,
      readinessReasons: readiness.reasons,
      readinessMissing: readiness.missing,
      needsQuickCheck: readiness.needsQuickCheck,
      quickCheckFields: readiness.quickCheckFields,
      readinessConfidence: readiness.confidence,
    };
  }

  private async recordEvent(
    workspaceId: string,
    brandId: string,
    eventName: string,
    metadata: Record<string, unknown>,
  ) {
    // Schema check constraint allows a fixed set of event names (see migrations).
    // Map newer funnel names onto allowed ones so analytics never 23514s.
    const allowedEventName = mapOnboardingAnalyticsEventName(eventName);
    if (!allowedEventName) {
      console.warn("Onboarding analytics event skipped (unmapped name)", {
        eventName,
      });
      return;
    }
    const { error } = await this.database
      .from("onboarding_analytics_events")
      .insert({
        workspace_id: workspaceId,
        brand_id: brandId,
        event_name: allowedEventName,
        metadata: { ...metadata, original_event_name: eventName },
      });
    if (error)
      console.warn("Onboarding analytics event was not recorded", {
        eventName: allowedEventName,
        originalEventName: eventName,
        code: error.code,
      });
  }

  private async materializePreviewItems(input: {
    batchId: string;
    workspaceId: string;
    brandId: string;
    userId: string;
    accessStates: Array<"FREE_PREVIEW" | "UNLOCKED">;
  }) {
    const { data: items, error: itemsError } = await this.database
      .from("onboarding_preview_items")
      .select(
        "id,item_key,platform,format,objective,content_pillar,topic,headline,caption,cta,rationale,recommended_day,template_key,project_id,preview_rank,access_state",
      )
      .eq("batch_id", input.batchId)
      .in("access_state", input.accessStates)
      .order("preview_rank", { ascending: true });
    if (itemsError) throw itemsError;

    // Materialisation can be retried from several entry points, so read the
    // customer brief here instead of relying on a caller to carry it through.
    const { data: onboardingBrief, error: onboardingBriefError } =
      await this.database
        .from("workspace_onboarding")
        .select(
          "main_goal_preference,primary_offer_preference,audience_focus_preference,notes_preference",
        )
        .eq("workspace_id", input.workspaceId)
        .maybeSingle();
    if (onboardingBriefError) throw onboardingBriefError;
    const briefPrimaryOffer =
      onboardingBrief?.primary_offer_preference?.trim() || null;
    const briefAudienceFocus =
      onboardingBrief?.audience_focus_preference?.trim() || null;
    const briefAudienceLabel = briefAudienceFocus
      ? (audienceFocusLabels[briefAudienceFocus] ?? briefAudienceFocus)
      : null;

    const patternCues = await loadOnboardingPatternCues(
      this.database,
      input.brandId,
      3,
    );
    const patternInstructions = patternCuesToInstructions(patternCues);
    const { data: instagramSource } = await this.database
      .from("brand_sources")
      .select("metadata")
      .eq("brand_id", input.brandId)
      .eq("source_type", "SOCIAL_PROFILE")
      .ilike("source_url", "%instagram.com%")
      .order("fetched_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const instagramInstruction = instagramVisualCueInstruction(
      (instagramSource?.metadata as Record<string, unknown> | null)
        ?.onboardingVisualAnalysis,
    );
    if (patternCues.length) {
      await this.recordEvent(
        input.workspaceId,
        input.brandId,
        "preview_patterns_attached",
        {
          batch_id: input.batchId,
          pattern_ids: patternCues.map((cue) => cue.id),
          sources: patternCues.map((cue) => cue.source),
        },
      );
    }

    // Shared business model + free-slot visual variety (2 free rendered posts).
    const { data: brandRow } = await this.database
      .from("brands")
      .select("name,industry,business_type,short_description")
      .eq("id", input.brandId)
      .maybeSingle();
    const { data: classification } = await this.database
      .from("brand_content_classifications")
      .select("business_model,business_model_confidence,customer_confirmed")
      .eq("brand_id", input.brandId)
      .maybeSingle();
    const { resolveBusinessModelForPreview } =
      await import("@/lib/onboarding/preview-content");
    const { previewVisualVarietyForModel } =
      await import("@/lib/onboarding/preview-visual-variety");
    const { formatCreativeVarietyAssignment } =
      await import("@/lib/creatives/strategy/variety-assignment");
    const businessModel = resolveBusinessModelForPreview({
      name: brandRow?.name,
      industry: brandRow?.industry,
      businessType: brandRow?.business_type,
      description: brandRow?.short_description,
      storedModel:
        typeof classification?.business_model === "string"
          ? (classification.business_model as import("@/lib/content-intelligence/types").BusinessModel)
          : null,
      storedConfidence:
        typeof classification?.business_model_confidence === "number"
          ? classification.business_model_confidence
          : null,
      customerConfirmed: Boolean(classification?.customer_confirmed),
    });
    // Soft-resolve preferred formats against real assets / testimonials.
    const { data: previewAssets } = await this.database
      .from("assets")
      .select(
        "id,type,subject_tags,do_not_use,approval_status,eligibility_status,width,height,metadata",
      )
      .eq("workspace_id", input.workspaceId)
      .eq("brand_id", input.brandId)
      .limit(40);
    const usableAssets = (previewAssets ?? []).filter(
      (asset) =>
        !asset.do_not_use &&
        asset.approval_status !== "REJECTED" &&
        (asset.width == null || asset.width >= 600) &&
        (asset.height == null || asset.height >= 600),
    );
    const assetBlob = usableAssets
      .map((asset) =>
        [
          asset.type,
          ...(asset.subject_tags ?? []),
          String(
            (asset.metadata as { assetType?: string } | null)?.assetType ?? "",
          ),
        ].join(" "),
      )
      .join(" ")
      .toLowerCase();
    const visualSlots = previewVisualVarietyForModel(businessModel, {
      hasAnyApprovedAsset: usableAssets.length > 0,
      hasScreenshot: /screenshot|interface|dashboard|app/.test(assetBlob),
      hasProductOrServicePhoto: usableAssets.some(
        (asset) =>
          asset.type !== "SCREENSHOT" &&
          asset.type !== "LOGO" &&
          !/logo|icon|wordmark/i.test((asset.subject_tags ?? []).join(" ")),
      ),
      hasBeforeAfter: /before.?after|transformation/.test(assetBlob),
      hasVerifiedTestimonial: /testimonial|review|quote|customer.?story/.test(
        assetBlob,
      ),
    });
    let freeSlotIndex = 0;

    for (const item of items ?? []) {
      if (item.project_id) continue;
      const isFreePreview = item.access_state === "FREE_PREVIEW";
      const slot = isFreePreview
        ? visualSlots[Math.min(freeSlotIndex, visualSlots.length - 1)]
        : null;
      if (isFreePreview) freeSlotIndex += 1;

      const fingerprint = `onboarding-preview:${input.batchId}:${item.item_key}`;
      const { data: existingProject, error: existingProjectError } =
        await this.database
          .from("creative_projects")
          .select("id")
          .eq("content_fingerprint", fingerprint)
          .maybeSingle();
      if (existingProjectError) throw existingProjectError;
      // Prefer a pattern whose format matches this item when available.
      const matchingCue =
        patternCues.find(
          (cue) =>
            cue.format &&
            item.format &&
            cue.format
              .toUpperCase()
              .includes(item.format.replace("_POST", "").toUpperCase()),
        ) ?? patternCues[0];
      const patternLine = matchingCue
        ? `Primary pattern cue: “${matchingCue.name}”${matchingCue.hookFormula ? ` (hook structure: ${matchingCue.hookFormula})` : ""}.`
        : "";
      const varietyLine = slot
        ? formatCreativeVarietyAssignment({
            creativeFormat: slot.creativeFormat,
            contentPillar: item.content_pillar,
            hookStyle: slot.hookStyle,
            ctaType: slot.ctaType,
            narrativeType: slot.narrativeType,
            platformOutputFormat: "INSTAGRAM_PORTRAIT",
          })
        : "";
      const aiPolicyLine = slot
        ? "Use customer-uploaded photos first. If none are usable, use a suitable image discovered on the verified business website. Only when neither source is available may OpenRouter create a complete post image, which must pass visual quality review before it can be shown. Never invent product UIs, products, customers, staff, premises, testimonials or results."
        : "Do not invent pricing, outcomes, testimonials, features, product interfaces, staff or premises.";

      const projectId =
        existingProject?.id ??
        (
          await this.database
            .from("creative_projects")
            .insert({
              workspace_id: input.workspaceId,
              brand_id: input.brandId,
              title: item.headline || item.topic,
              objective: item.objective,
              offer: item.topic,
              audience_override: null,
              additional_instructions: [
                "This is a free onboarding preview.",
                "Use only the verified business facts and source assets available to this workspace.",
                `Onboarding visual tier: ${freeSlotIndex === 1 ? "PRIMARY" : "SECONDARY"}.`,
                aiPolicyLine,
                `Business model: ${businessModel}.`,
                onboardingBrief?.main_goal_preference
                  ? `Customer's stated outcome: ${onboardingBrief.main_goal_preference}.`
                  : "",
                briefPrimaryOffer
                  ? `Customer's priority offer: ${briefPrimaryOffer}. Make this the clearest focus unless the source evidence makes that unsafe.`
                  : "",
                briefAudienceLabel
                  ? `Customer's priority audience: ${briefAudienceLabel}.`
                  : "",
                onboardingBrief?.notes_preference
                  ? `Customer's guardrails or timely detail: ${onboardingBrief.notes_preference}.`
                  : "",
                slot
                  ? `Required visual treatment: ${slot.label} (${slot.creativeFormat}).`
                  : "",
                `Content pillar: ${item.content_pillar}.`,
                `Preview rationale: ${item.rationale}`,
                varietyLine,
                patternLine,
                patternInstructions,
                instagramInstruction,
                "Adapt caption length and CTA for the target platform. Do not reuse one identical caption across networks.",
              ]
                .filter(Boolean)
                .join(" "),
              output_format:
                item.format === "SHORT_REEL"
                  ? "INSTAGRAM_STORY"
                  : "INSTAGRAM_PORTRAIT",
              creative_type:
                item.format === "SHORT_REEL"
                  ? "SHORT_REEL"
                  : item.format === "CAROUSEL"
                    ? "CAROUSEL"
                    : "IMAGE_POST",
              platform: item.platform,
              status: "QUEUED",
              content_fingerprint: fingerprint,
              created_by_user_id: input.userId,
            })
            .select("id")
            .single()
            .then(({ data, error }) => {
              if (error || !data)
                throw error ?? new Error("Preview project was not created.");
              return data;
            })
        ).id;
      // Atomically claim the preview item only if no concurrent request already linked a project.
      const { data: claimedItem, error: itemUpdateError } = await this.database
        .from("onboarding_preview_items")
        .update({ project_id: projectId, generation_status: "PLANNED" })
        .eq("id", item.id)
        .is("project_id", null)
        .select("id")
        .maybeSingle();
      if (itemUpdateError) throw itemUpdateError;
      if (!claimedItem) {
        // Another concurrent request already linked a project to this preview item.
        continue;
      }
      const { data: upsertedJob, error: jobError } = await this.database
        .from("generation_jobs")
        .upsert(
          {
            workspace_id: input.workspaceId,
            brand_id: input.brandId,
            project_id: projectId,
            job_type: "CREATIVE_PLANNING",
            status: "QUEUED",
            idempotency_key: fingerprint,
            input_payload: { userId: input.userId, mode: "INITIAL" },
            next_attempt_at: new Date().toISOString(),
            priority: 25,
          },
          { onConflict: "idempotency_key", ignoreDuplicates: true },
        )
        .select("id")
        .maybeSingle();
      if (jobError) throw jobError;

      let jobId = upsertedJob?.id ?? null;
      if (!jobId) {
        const { data: existingJob } = await this.database
          .from("generation_jobs")
          .select("id,status,project_id")
          .eq("idempotency_key", fingerprint)
          .maybeSingle();
        if (existingJob?.project_id && existingJob.project_id !== projectId) {
          // Point preview item at the project that actually owns the generation job
          // so it never orphans on a duplicate project row.
          await this.database
            .from("onboarding_preview_items")
            .update({ project_id: existingJob.project_id })
            .eq("id", item.id);
        }
        if (existingJob?.status === "QUEUED") {
          jobId = existingJob.id;
        }
      }
      if (jobId) {
        try {
          const { dispatchGenerationJob } = await import(
            "@/lib/jobs/dispatch-generation-job"
          );
          await dispatchGenerationJob({
            jobId,
            jobType: "CREATIVE_PLANNING",
          });
        } catch (dispatchError) {
          console.warn("Onboarding preview job dispatch failed", {
            brandId: input.brandId,
            jobId,
            reason:
              dispatchError instanceof Error
                ? dispatchError.message
                : "UNKNOWN",
          });
        }
      }
    }
  }

  /**
   * Conversion path: promote PREVIEW_READY only when 3 free posts pass quality
   * (media + copy). Failed posts are replaced with next-ranked planned concepts.
   */
  async ensurePremiumPreviewReady(input: {
    workspaceId: string;
    brandId: string;
    userId: string;
  }) {
    if (!isConversionOnboardingV1Enabled()) return { ready: false as const };

    const { data: batch } = await this.database
      .from("onboarding_preview_batches")
      .select("id")
      .eq("brand_id", input.brandId)
      .eq("version", 1)
      .maybeSingle();
    if (!batch) return { ready: false as const };

    const { data: items } = await this.database
      .from("onboarding_preview_items")
      .select(
        "id,item_key,project_id,platform,format,headline,caption,cta,template_key,preview_rank,access_state,generation_status,rendered_media_id,asset_id",
      )
      .eq("batch_id", batch.id)
      .neq("access_state", "DISCARDED");
    const free = (items ?? []).filter(
      (item) =>
        item.access_state === "FREE_PREVIEW" ||
        item.access_state === "UNLOCKED",
    );
    const projectIds = free.flatMap((item) =>
      item.project_id ? [item.project_id] : [],
    );
    type VersionRow = {
      project_id: string;
      id: string;
      final_asset_id: string | null;
      headline: string | null;
      caption: string | null;
      call_to_action: string | null;
      assets: { storage_path: string } | { storage_path: string }[] | null;
    };
    const { data: projectsData } = projectIds.length
      ? await this.database
          .from("creative_projects")
          .select("id,status")
          .in("id", projectIds)
      : { data: [] as Array<{ id: string; status: string }> };
    const projectStatusById = new Map(
      (projectsData ?? []).map((row) => [row.id, row.status] as const),
    );
    const { data: versionsData } = projectIds.length
      ? await this.database
          .from("creative_versions")
          .select(
            "project_id,id,final_asset_id,headline,caption,call_to_action,assets!creative_versions_final_asset_id_fkey(storage_path)",
          )
          .in("project_id", projectIds)
          .order("version_number", { ascending: false })
      : { data: [] as VersionRow[] };
    const versions = (versionsData ?? []) as VersionRow[];
    const versionByProject = new Map<string, VersionRow>();
    for (const version of versions) {
      if (version.project_id && !versionByProject.has(version.project_id))
        versionByProject.set(version.project_id, version);
    }

    const { data: brand } = await this.database
      .from("brands")
      .select("name")
      .eq("id", input.brandId)
      .maybeSingle();
    const { data: offerings } = await this.database
      .from("products_services")
      .select("name")
      .eq("brand_id", input.brandId)
      .eq("is_active", true)
      .limit(12);

    const { preferFinalPreviewCopy } =
      await import("@/lib/onboarding/preview-writeback");
    const freeHydrated = free.map((item) => {
      const version = item.project_id
        ? versionByProject.get(item.project_id)
        : null;
      const asset = relationOne(version?.assets) as {
        storage_path?: string;
      } | null;
      const projectStatus = item.project_id
        ? (projectStatusById.get(item.project_id) ?? null)
        : null;
      const copy = preferFinalPreviewCopy({
        generationStatus:
          item.generation_status === "MEDIA_READY" ||
          item.generation_status === "COMPLETE" ||
          (projectStatus === "READY" && version?.id)
            ? "MEDIA_READY"
            : item.generation_status,
        itemHeadline: item.headline,
        itemCaption: item.caption,
        itemCta: item.cta,
        versionHeadline: version?.headline,
        versionCaption: version?.caption,
        versionCta: version?.call_to_action,
      });
      return {
        ...item,
        headline: copy.headline,
        caption: copy.caption,
        cta: copy.cta,
        image_url: asset?.storage_path ? asset.storage_path : null,
        project_status: projectStatus,
        generation_status:
          copy.isFinal && asset?.storage_path
            ? "MEDIA_READY"
            : item.generation_status,
        final_asset_id: version?.final_asset_id ?? item.rendered_media_id,
        is_final_copy: copy.isFinal,
      };
    });

    const reports = freeHydrated.map((item) =>
      evaluateOnboardingPreviewQuality({
        generatedPostId: item.id,
        headline: item.headline,
        caption: item.caption,
        cta: item.cta,
        imageUrl: item.image_url,
        projectStatus: item.project_status,
        format: item.format,
        businessName: brand?.name,
        offeringNames: (offerings ?? []).map((row) => row.name),
        templateFamily: item.template_key,
        siblingTemplateFamilies: freeHydrated
          .filter((other) => other.id !== item.id)
          .map((other) => other.template_key)
          .filter(Boolean) as string[],
        generationStatus: item.generation_status,
        hasFinalCreativeCopy: item.is_final_copy,
        finalAssetId: item.final_asset_id,
      }),
    );

    const passes = reports.filter((report) => report.result === "PASS");
    if (freePreviewReady(passes.length)) {
      await this.database
        .from("workspace_onboarding")
        .update({ status: "PREVIEW_READY", brand_id: input.brandId })
        .eq("workspace_id", input.workspaceId)
        .in("status", ["GENERATING_PREVIEW_POSTS", "CREATING_CONTENT_PLAN"]);
      await this.recordEvent(
        input.workspaceId,
        input.brandId,
        "preview_ready",
        {
          batch_id: batch.id,
          passed: passes.length,
        },
      );
      await recordConversionFunnelEvent(this.database, {
        workspaceId: input.workspaceId,
        brandId: input.brandId,
        eventName: conversionFunnelEvents.PREVIEW_READY,
        metadata: { batch_id: batch.id, passed: passes.length },
      });
      try {
        const seeded = await seedOnboardingActivationCalendar({
          database: this.database,
          workspaceId: input.workspaceId,
          brandId: input.brandId,
          userId: input.userId,
        });
        await recordConversionFunnelEvent(this.database, {
          workspaceId: input.workspaceId,
          brandId: input.brandId,
          eventName: conversionFunnelEvents.ACTIVATION_CALENDAR_SEEDED,
          metadata: { seeded: seeded.seeded, batch_id: batch.id },
        });
      } catch (error) {
        console.warn("Activation calendar seed failed", {
          brandId: input.brandId,
          reason: error instanceof Error ? error.message : "UNKNOWN",
        });
      }
      return { ready: true as const, passed: passes.length };
    }

    // Retry terminal failures, plus a completed result that cannot meet its
    // declared format (for example, one image produced for a carousel). A
    // queued/processing render is still left alone.
    const failed = freeHydrated.filter(
      (item, index) =>
        reports[index]?.result !== "PASS" &&
        (item.generation_status === "FAILED" ||
          item.project_status === "FAILED" ||
          (item.project_status === "READY" &&
            reports[index]?.reasons.includes("incomplete_carousel"))),
    );
    if (!failed.length) return { ready: false as const, passed: passes.length };

    const { data: planned } = await this.database
      .from("onboarding_planned_concepts")
      .select(
        "id,title,hook,objective,category,recommended_format,score,metadata,status",
      )
      .eq("batch_id", batch.id)
      .eq("status", "PLANNED")
      .order("score", { ascending: false })
      .limit(12);

    const excluded = new Set(free.map((item) => item.item_key));
    let replaced = 0;
    for (const failedItem of failed.slice(
      0,
      Math.max(0, FREE_PREVIEW_RENDER_COUNT - passes.length),
    )) {
      const metaCandidates = (planned ?? []).map((row) => {
        const meta =
          row.metadata && typeof row.metadata === "object"
            ? (row.metadata as Record<string, unknown>)
            : {};
        return {
          itemKey:
            typeof meta.item_key === "string"
              ? meta.item_key
              : `planned-${row.id}`,
          platform: "INSTAGRAM" as const,
          // A replacement must be renderable by the one-image onboarding
          // renderer. Full carousels are generated only after onboarding.
          format: "IMAGE_POST" as const,
          objective: row.objective,
          contentPillar: row.category,
          topic: row.title,
          headline: row.hook,
          caption:
            typeof meta.caption === "string"
              ? meta.caption
              : `${row.hook}. ${row.objective}`,
          cta: typeof meta.cta === "string" ? meta.cta : "Learn more",
          rationale: row.objective,
          recommendedDay: 1,
          templateKey: "educational-tip",
          previewScore: Number(row.score ?? 5),
          accessState: "LOCKED" as const,
          plannedId: row.id,
        };
      });
      const next = nextReplacementCandidate(metaCandidates, excluded);
      if (!next) continue;
      excluded.add(next.itemKey);

      await this.database
        .from("onboarding_preview_items")
        .update({ access_state: "DISCARDED", generation_status: "FAILED" })
        .eq("id", failedItem.id);

      const { data: inserted, error: insertError } = await this.database
        .from("onboarding_preview_items")
        .upsert(
          {
            batch_id: batch.id,
            item_key: next.itemKey,
            platform: next.platform,
            format: next.format,
            objective: next.objective,
            content_pillar: next.contentPillar,
            topic: next.topic,
            headline: next.headline,
            caption: next.caption,
            cta: next.cta,
            rationale: next.rationale,
            recommended_day: next.recommendedDay,
            template_key: next.templateKey,
            preview_score: next.previewScore,
            preview_rank: failedItem.preview_rank ?? 1,
            access_state: "FREE_PREVIEW",
            generation_status: "COPY_READY",
          },
          { onConflict: "batch_id,item_key" },
        )
        .select("id")
        .maybeSingle();
      if (insertError) continue;

      if ("plannedId" in next && next.plannedId) {
        await this.database
          .from("onboarding_planned_concepts")
          .update({ status: "SELECTED_FOR_RENDER", is_premium_render: true })
          .eq("id", next.plannedId);
      }

      if (inserted?.id || next.itemKey) {
        replaced += 1;
      }
    }

    if (replaced > 0) {
      await this.materializePreviewItems({
        batchId: batch.id,
        workspaceId: input.workspaceId,
        brandId: input.brandId,
        userId: input.userId,
        accessStates: ["FREE_PREVIEW"],
      });
      await this.recordEvent(
        input.workspaceId,
        input.brandId,
        "preview_replacement_queued",
        { replaced },
      );
    }

    return { ready: false as const, passed: passes.length, replaced };
  }

  /**
   * Lightweight status for the creating step (poll + timeout UI).
   */
  async getPreviewGenerationStatus(input: { brandId: string }): Promise<{
    ready: boolean;
    freeCount: number;
    readyCount: number;
    failedCount: number;
    pendingCount: number;
    status: string | null;
    batchId: string | null;
    failureReasons: string[];
    failedItemIds: string[];
    readyItemIds: string[];
  }> {
    const { data: batch } = await this.database
      .from("onboarding_preview_batches")
      .select("id")
      .eq("brand_id", input.brandId)
      .eq("version", 1)
      .maybeSingle();
    if (!batch) {
      return {
        ready: false,
        freeCount: 0,
        readyCount: 0,
        failedCount: 0,
        pendingCount: 0,
        status: null,
        batchId: null,
        failureReasons: ["no_preview_batch"],
        failedItemIds: [],
        readyItemIds: [],
      };
    }

    const { data: items } = await this.database
      .from("onboarding_preview_items")
      .select(
        "id,project_id,headline,caption,cta,format,access_state,generation_status,rendered_media_id",
      )
      .eq("batch_id", batch.id)
      .in("access_state", ["FREE_PREVIEW", "UNLOCKED"]);

    const free = items ?? [];
    const projectIds = free.flatMap((item) =>
      item.project_id ? [item.project_id] : [],
    );
    const { data: projects } = projectIds.length
      ? await this.database
          .from("creative_projects")
          .select("id,status")
          .in("id", projectIds)
      : { data: [] as Array<{ id: string; status: string }> };
    const projectStatus = new Map(
      (projects ?? []).map((row) => [row.id, row.status]),
    );

    const { data: versions } = projectIds.length
      ? await this.database
          .from("creative_versions")
          .select(
            "project_id,id,final_asset_id,headline,caption,call_to_action,assets!creative_versions_final_asset_id_fkey(storage_path)",
          )
          .in("project_id", projectIds)
          .order("version_number", { ascending: false })
      : {
          data: [] as Array<{
            project_id: string;
            id: string;
            final_asset_id: string | null;
            headline: string | null;
            caption: string | null;
            call_to_action: string | null;
            assets: unknown;
          }>,
        };

    const versionByProject = new Map<
      string,
      NonNullable<typeof versions>[number]
    >();
    const imageByProject = new Map<string, string | null>();
    for (const version of versions ?? []) {
      if (versionByProject.has(version.project_id)) continue;
      versionByProject.set(version.project_id, version);
      const asset = relationOne(version.assets) as {
        storage_path?: string;
      } | null;
      imageByProject.set(
        version.project_id,
        asset?.storage_path ? asset.storage_path : null,
      );
    }

    const { preferFinalPreviewCopy } =
      await import("@/lib/onboarding/preview-writeback");
    let readyCount = 0;
    let failedCount = 0;
    let pendingCount = 0;
    const failureReasons: string[] = [];
    const failedItemIds: string[] = [];
    const readyItemIds: string[] = [];

    for (const item of free) {
      const pStatus = item.project_id
        ? (projectStatus.get(item.project_id) ?? null)
        : null;
      const version = item.project_id
        ? versionByProject.get(item.project_id)
        : null;
      const imageUrl = item.project_id
        ? (imageByProject.get(item.project_id) ?? null)
        : null;
      const copy = preferFinalPreviewCopy({
        generationStatus:
          item.generation_status === "MEDIA_READY" ||
          item.generation_status === "COMPLETE" ||
          (pStatus === "READY" && version?.id)
            ? "MEDIA_READY"
            : item.generation_status,
        itemHeadline: item.headline,
        itemCaption: item.caption,
        itemCta: item.cta,
        versionHeadline: version?.headline,
        versionCaption: version?.caption,
        versionCta: version?.call_to_action,
      });
      const report = evaluateOnboardingPreviewQuality({
        generatedPostId: item.id,
        headline: copy.headline,
        caption: copy.caption,
        cta: copy.cta,
        imageUrl,
        projectStatus: pStatus,
        format: item.format,
        generationStatus: copy.isFinal ? "MEDIA_READY" : item.generation_status,
        hasFinalCreativeCopy: copy.isFinal,
        finalAssetId: version?.final_asset_id ?? item.rendered_media_id,
      });
      if (report.result === "PASS") {
        readyCount += 1;
        readyItemIds.push(item.id);
        continue;
      }
      if (pStatus === "FAILED" || item.generation_status === "FAILED") {
        failedCount += 1;
        failedItemIds.push(item.id);
        failureReasons.push(
          ...report.reasons.map((reason) => `${item.id}:${reason}`),
        );
        if (!report.reasons.length)
          failureReasons.push(`${item.id}:project_failed`);
        continue;
      }
      // Queued / rendering / missing media without hard failure = pending.
      pendingCount += 1;
      if (report.reasons.length)
        failureReasons.push(
          ...report.reasons.map((reason) => `${item.id}:${reason}`),
        );
    }

    const { data: onboarding } = await this.database
      .from("workspace_onboarding")
      .select("status")
      .eq("brand_id", input.brandId)
      .maybeSingle();

    return {
      ready: freePreviewReady(readyCount),
      freeCount: free.length,
      readyCount,
      failedCount,
      pendingCount,
      status: onboarding?.status ?? null,
      batchId: batch.id,
      failureReasons: [...new Set(failureReasons)].slice(0, 20),
      failedItemIds,
      readyItemIds,
    };
  }

  /**
   * User-facing recovery.
   * - mode `failed_only`: re-queue only failed free items; keep successful ones
   * - mode `all`: discard all free free-preview items and re-queue (same batch)
   * Never creates a second batch (version=1 is unique per brand).
   */
  async retryFailedFreePreviews(input: {
    workspaceId: string;
    brandId: string;
    userId: string;
    mode?: "failed_only" | "all";
  }) {
    const mode = input.mode ?? "failed_only";
    const { data: batch } = await this.database
      .from("onboarding_preview_batches")
      .select("id")
      .eq("brand_id", input.brandId)
      .eq("version", 1)
      .maybeSingle();
    if (!batch) {
      const { data: latestRun } = await this.database
        .from("business_research_runs")
        .select("id")
        .eq("brand_id", input.brandId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      return this.prepare({
        runId: latestRun?.id ?? input.brandId,
        workspaceId: input.workspaceId,
        brandId: input.brandId,
      });
    }

    const status = await this.getPreviewGenerationStatus({
      brandId: input.brandId,
    });
    if (status.ready) {
      return { ready: true as const, retried: 0, mode, failureReasons: [] };
    }

    const { data: freeItems } = await this.database
      .from("onboarding_preview_items")
      .select(
        "id,project_id,generation_status,item_key,platform,format,objective,content_pillar,topic,headline,caption,cta,rationale,recommended_day,template_key,preview_score,preview_rank",
      )
      .eq("batch_id", batch.id)
      .eq("access_state", "FREE_PREVIEW");

    const free = freeItems ?? [];
    const readySet = new Set(status.readyItemIds);
    const failedSet = new Set(status.failedItemIds);
    // failed_only: retry hard failures first; if none, re-queue hung pending items.
    // all: discard every non-ready free item (successful posts stay).
    const toRetry =
      mode === "all"
        ? free.filter((item) => !readySet.has(item.id))
        : failedSet.size > 0
          ? free.filter((item) => failedSet.has(item.id))
          : free.filter((item) => !readySet.has(item.id));

    const retryToken = Date.now().toString(36);
    let retried = 0;
    for (const item of toRetry) {
      if (item.project_id) {
        await this.database
          .from("creative_projects")
          .update({
            status: "FAILED",
            content_fingerprint: null,
          })
          .eq("id", item.project_id)
          .neq("status", "READY");
      }
      await this.database
        .from("onboarding_preview_items")
        .update({ access_state: "DISCARDED", generation_status: "FAILED" })
        .eq("id", item.id);
      await this.database.from("onboarding_preview_items").insert({
        batch_id: batch.id,
        item_key: `${item.item_key}-retry-${retryToken}`,
        platform: item.platform,
        // Never repeat an incomplete carousel in the free preview flow.
        format: "IMAGE_POST",
        objective: item.objective,
        content_pillar: item.content_pillar,
        topic: item.topic,
        headline: item.headline,
        caption: item.caption,
        cta: item.cta,
        rationale: item.rationale,
        recommended_day: item.recommended_day,
        template_key: item.template_key,
        preview_score: item.preview_score,
        preview_rank: item.preview_rank,
        access_state: "FREE_PREVIEW",
        generation_status: "COPY_READY",
        project_id: null,
      });
      retried += 1;
    }

    // Promote replacements if free slots dropped below the free-render count.
    await this.ensurePremiumPreviewReady({
      workspaceId: input.workspaceId,
      brandId: input.brandId,
      userId: input.userId,
    });

    await this.materializePreviewItems({
      batchId: batch.id,
      workspaceId: input.workspaceId,
      brandId: input.brandId,
      userId: input.userId,
      accessStates: ["FREE_PREVIEW"],
    });

    await this.database
      .from("workspace_onboarding")
      .update({
        status: "GENERATING_PREVIEW_POSTS",
        brand_id: input.brandId,
      })
      .eq("workspace_id", input.workspaceId);

    console.warn("onboarding_preview_retry", {
      brandId: input.brandId,
      batchId: batch.id,
      mode,
      retried,
      failureReasons: status.failureReasons,
    });

    await this.recordEvent(
      input.workspaceId,
      input.brandId,
      "preview_generation_started",
      {
        batch_id: batch.id,
        retried,
        mode,
        source: "user_retry",
        failure_reasons: status.failureReasons,
      },
    );

    return {
      ready: false as const,
      retried,
      mode,
      failureReasons: status.failureReasons,
    };
  }

  async unlockForWorkspace(workspaceId: string) {
    const { data: batches, error: batchesError } = await this.database
      .from("onboarding_preview_batches")
      .select("id,brand_id")
      .eq("workspace_id", workspaceId)
      .in("status", ["READY", "UNLOCKED"]);
    if (batchesError) throw batchesError;
    const batchIds = (batches ?? []).map((batch) => batch.id);
    if (!batchIds.length) return { unlocked: 0 };
    const { error: itemsError } = await this.database
      .from("onboarding_preview_items")
      .update({ access_state: "UNLOCKED" })
      .in("batch_id", batchIds)
      .eq("access_state", "LOCKED");
    if (itemsError) throw itemsError;
    const { error: batchError } = await this.database
      .from("onboarding_preview_batches")
      .update({ status: "UNLOCKED" })
      .in("id", batchIds);
    if (batchError) throw batchError;
    const { data: onboarding, error: onboardingError } = await this.database
      .from("workspace_onboarding")
      .select("owner_user_id")
      .eq("workspace_id", workspaceId)
      .maybeSingle();
    if (onboardingError) throw onboardingError;
    if (onboarding?.owner_user_id)
      await Promise.all(
        (batches ?? []).map((batch) =>
          this.materializePreviewItems({
            batchId: batch.id,
            workspaceId,
            brandId: batch.brand_id,
            userId: onboarding.owner_user_id,
            accessStates: ["UNLOCKED"],
          }),
        ),
      );
    await this.database
      .from("workspace_onboarding")
      .update({
        status: "CORE_COMPLETE",
        core_completed_at: new Date().toISOString(),
      })
      .eq("workspace_id", workspaceId)
      .in("status", [
        "AWAITING_UPGRADE",
        "PREVIEW_READY",
        "SUBSCRIPTION_ACTIVE",
      ]);
    if (onboarding?.owner_user_id) {
      for (const batch of batches ?? []) {
        try {
          await seedOnboardingActivationCalendar({
            database: this.database,
            workspaceId,
            brandId: batch.brand_id,
            userId: onboarding.owner_user_id,
          });
        } catch {
          // best-effort
        }
      }
    }
    await Promise.all(
      (batches ?? []).map((batch) =>
        this.recordEvent(workspaceId, batch.brand_id, "content_unlocked", {
          batch_id: batch.id,
          batch_count: batchIds.length,
        }),
      ),
    );
    await recordConversionFunnelEvent(this.database, {
      workspaceId,
      brandId: batches?.[0]?.brand_id ?? null,
      eventName: conversionFunnelEvents.CONTENT_UNLOCKED,
      metadata: { batch_count: batchIds.length },
    });
    return { unlocked: batchIds.length };
  }
}

export async function listOnboardingPreview(
  database: SupabaseClient,
  brandId: string,
  options?: { ensureReadyUserId?: string; workspaceId?: string },
) {
  const { data: batch, error: batchError } = await database
    .from("onboarding_preview_batches")
    .select("id,status,period_label,business_type")
    .eq("brand_id", brandId)
    .eq("version", 1)
    .maybeSingle();
  if (batchError) throw batchError;
  if (!batch) return null;

  if (
    isConversionOnboardingV1Enabled() &&
    options?.ensureReadyUserId &&
    options.workspaceId
  ) {
    try {
      await new OnboardingPreviewService(database).ensurePremiumPreviewReady({
        workspaceId: options.workspaceId,
        brandId,
        userId: options.ensureReadyUserId,
      });
    } catch (error) {
      console.warn("ensurePremiumPreviewReady failed", {
        brandId,
        reason: error instanceof Error ? error.message : "UNKNOWN",
      });
    }
  }
  const { data: items, error: itemsError } = await database
    .from("onboarding_preview_items")
    .select(
      "id,project_id,platform,format,objective,content_pillar,topic,headline,caption,cta,rationale,recommended_day,template_key,preview_score,preview_rank,access_state,generation_status,creative_version_id,rendered_media_id,asset_id",
    )
    .eq("batch_id", batch.id)
    .neq("access_state", "DISCARDED")
    .order("preview_rank");
  if (itemsError) throw itemsError;
  const projectIds = (items ?? []).flatMap((item) =>
    item.project_id ? [item.project_id] : [],
  );

  // Load project status directly so queued/running/failed show before any version exists.
  const { data: projects, error: projectsError } = projectIds.length
    ? await database
        .from("creative_projects")
        .select("id,status,additional_instructions,creative_type")
        .in("id", projectIds)
    : { data: [], error: null };
  if (projectsError) {
    console.error("listOnboardingPreview projects query failed", {
      brandId,
      message: projectsError.message,
    });
  }
  const projectById = new Map(
    (projects ?? []).map((row) => [row.id, row] as const),
  );

  const { data: versions, error: versionsError } = projectIds.length
    ? await database
        .from("creative_versions")
        .select(
          "project_id,id,final_asset_id,headline,caption,call_to_action,supporting_copy,assets!creative_versions_final_asset_id_fkey(storage_path)",
        )
        .in("project_id", projectIds)
        .order("version_number", { ascending: false })
    : { data: [], error: null };
  if (versionsError) {
    // Never hard-crash the onboarding preview step on embed/query issues.
    console.error("listOnboardingPreview versions query failed", {
      brandId,
      message: versionsError.message,
      code: versionsError.code,
      details: versionsError.details,
    });
  }
  const versionByProject = new Map<
    string,
    NonNullable<typeof versions>[number]
  >();
  for (const version of versions ?? [])
    if (!versionByProject.has(version.project_id))
      versionByProject.set(version.project_id, version);

  // Resolve final media paths: write-back rendered_media_id first, then version asset.
  const finalAssetIds = [
    ...new Set(
      (items ?? [])
        .flatMap((item) => {
          const version = item.project_id
            ? versionByProject.get(item.project_id)
            : null;
          return [
            item.rendered_media_id,
            item.asset_id,
            version?.final_asset_id ?? null,
          ];
        })
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  const { data: finalAssets, error: finalAssetsError } = finalAssetIds.length
    ? await database
        .from("assets")
        .select("id,storage_path")
        .in("id", finalAssetIds)
    : {
        data: [] as Array<{ id: string; storage_path: string | null }>,
        error: null,
      };
  if (finalAssetsError) {
    console.error("listOnboardingPreview assets query failed", {
      brandId,
      message: finalAssetsError.message,
    });
  }
  const pathByAssetId = new Map(
    (finalAssets ?? []).map((row) => [row.id, row.storage_path] as const),
  );

  const { preferFinalPreviewCopy } =
    await import("@/lib/onboarding/preview-writeback");
  const storage = new SupabaseAssetStorage();
  const hydratedItems = await Promise.all(
    (items ?? []).map(async (item) => {
      const project = item.project_id ? projectById.get(item.project_id) : null;
      const version = item.project_id
        ? versionByProject.get(item.project_id)
        : null;
      const versionAsset = relationOne(version?.assets) as {
        storage_path?: string;
      } | null;
      const finalAssetId =
        item.rendered_media_id ||
        version?.final_asset_id ||
        item.asset_id ||
        null;
      const storagePath =
        (finalAssetId ? pathByAssetId.get(finalAssetId) : null) ||
        versionAsset?.storage_path ||
        null;

      // Backfill write-back when generation already finished without update.
      if (
        item.project_id &&
        version?.id &&
        version.final_asset_id &&
        item.generation_status !== "MEDIA_READY" &&
        item.generation_status !== "COMPLETE" &&
        project?.status === "READY"
      ) {
        try {
          const { writeBackOnboardingPreviewItem } =
            await import("@/lib/onboarding/preview-writeback");
          await writeBackOnboardingPreviewItem(database, {
            projectId: item.project_id,
            versionId: version.id,
            finalAssetId: version.final_asset_id,
            headline: version.headline,
            caption: version.caption,
            cta: version.call_to_action,
            generationStatus: "MEDIA_READY",
          });
        } catch {
          // best-effort hydration path
        }
      }

      const copy = preferFinalPreviewCopy({
        generationStatus:
          item.generation_status === "MEDIA_READY" ||
          item.generation_status === "COMPLETE" ||
          (project?.status === "READY" && version?.id)
            ? "MEDIA_READY"
            : item.generation_status,
        itemHeadline: item.headline,
        itemCaption: item.caption,
        itemCta: item.cta,
        versionHeadline: version?.headline,
        versionCaption: version?.caption,
        versionCta: version?.call_to_action,
      });

      let image_url: string | null = null;
      if (storagePath) {
        try {
          image_url = await storage.createSignedUrl({
            path: storagePath,
            expiresIn: 600,
          });
        } catch (error) {
          // A stale/deleted asset should leave this individual card in its
          // queued state, never make the complete checkout preview disappear.
          console.warn("Onboarding preview asset could not be signed", {
            brandId,
            itemId: item.id,
            reason: error instanceof Error ? error.message : "UNKNOWN",
          });
        }
      }

      return {
        ...item,
        headline: copy.headline,
        caption: copy.caption,
        cta: copy.cta,
        creative_version_id: version?.id ?? item.creative_version_id ?? null,
        final_asset_id: finalAssetId,
        generation_status:
          copy.isFinal && image_url ? "MEDIA_READY" : item.generation_status,
        project_status: project?.status ?? null,
        is_final_copy: copy.isFinal,
        image_url,
        visual_treatment_label: (() => {
          const instructions = project?.additional_instructions ?? "";
          const match = instructions.match(
            /Required visual treatment:\s*([^(]+)/i,
          );
          return match?.[1]?.trim() ?? null;
        })(),
      };
    }),
  );
  return { ...batch, items: hydratedItems };
}
