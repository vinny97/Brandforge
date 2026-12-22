import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { reserveAndQueueAutopilotGeneration } from "@/lib/content/autopilot-generation-job";
import { planAutopilotSlotConcepts } from "@/lib/content-generation";
import {
  isAutopilotMultiConceptSelectionEnabled,
  isAutopilotGpuVisualsEnabled,
} from "@/lib/config/features";
import { gpuConfigured } from "@/lib/gpu/service";
import { nextScheduleSlot } from "@/lib/content/scheduling";
import { scheduleDaysForFrequency } from "@/lib/content/post-service";
import { isCreativePlanVarietyEnabled } from "@/lib/config/features";
import { getRecentCreativeHistory } from "@/lib/creatives/history";
import {
  buildAutopilotEvidenceOpportunities,
  selectAutopilotEvidenceOpportunity,
  type AutopilotEvidenceOpportunity,
} from "@/lib/content/autopilot-evidence";
import {
  assignPlanVariety,
  validateCreativeMix,
  type PlanVarietyAssignment,
  type VarietyCandidate,
} from "@/lib/creatives/strategy";
import { loadTimelyContextInstruction } from "@/lib/content/timely-context";
import {
  isReelCapableProvider,
  resolveAutopilotReelsPerWeek,
  selectReelSlotIndices,
} from "@/lib/brandforge/video/autopilot-reel-service";
import {
  resolveAutopilotTikTokSlideshowsPerWeek,
  resolveAutopilotTikTokSlideshowTemplateId,
  selectTikTokSlideshowSlotIndices,
} from "@/lib/creatives/tiktok-slideshow/autopilot-slideshow-service";

const providers = [
  "INSTAGRAM",
  "TIKTOK",
  "LINKEDIN",
  "TWITTER",
  "YOUTUBE",
  "FACEBOOK",
] as const;
type Provider = (typeof providers)[number];

/**
 * Backend batch policy: Autopilot visuals are rendered on the Modal GPU fleet
 * (never selectable by end users). Consumed by generateAndStoreSupportingBackground
 * via the "ai-media:<model>:<provider>" override contract.
 */
const AUTPILOT_BATCH_IMAGE_MODEL = "ai-media:qwen-image-modal:modal";

function autopilotVisualInstruction(gpuVisualsEnabled: boolean) {
  return gpuVisualsEnabled
    ? "AI supporting visuals for this Autopilot slot are generated on BrandForge's own GPU fleet. Prefer approved real assets; use an AI supporting visual only when no approved asset fits the post."
    : "AI supporting visuals are disabled for this Autopilot slot. Prefer approved real assets; otherwise use a deterministic typography, checklist or process layout.";
}

type AutopilotPlan = {
  id: string;
  workspace_id: string;
  brand_id: string;
  state: "DRAFT" | "ACTIVE" | "PAUSED";
  business_type: string | null;
  goals: string[];
  posts_per_week: number;
  schedule_days: number[];
  default_post_time: string;
  timezone: string;
  approval_required: boolean;
  brand_voice_override: string | null;
  content_preferences?: unknown;
};

export type AutopilotPlannerResult = {
  planId: string;
  created: number;
  skipped: number;
  reason?: string;
};

async function recordActivity(
  plan: Pick<AutopilotPlan, "id" | "workspace_id">,
  eventType: string,
  message: string,
  metadata: Record<string, unknown> = {},
) {
  const { error } = await createSupabaseAdminClient()
    .from("autopilot_activity_events")
    .insert({
      plan_id: plan.id,
      workspace_id: plan.workspace_id,
      event_type: eventType,
      message,
      metadata,
    });
  if (error) console.warn("Autopilot activity could not be recorded", error);
}

function formatFor(provider: Provider) {
  if (provider === "FACEBOOK") return "FACEBOOK_LANDSCAPE";
  if (provider === "TIKTOK" || provider === "YOUTUBE") return "INSTAGRAM_STORY";
  return "INSTAGRAM_PORTRAIT";
}

function providerLabel(provider: Provider) {
  if (provider === "FACEBOOK") return "Facebook";
  return provider === "TWITTER"
    ? "X"
    : provider[0] + provider.slice(1).toLowerCase();
}

function callToActionForSlot(input: {
  assignment?: PlanVarietyAssignment;
  evidence: AutopilotEvidenceOpportunity;
}) {
  switch (input.assignment?.ctaType) {
    case "save":
      return "Save for later";
    case "reply":
      return "Tell us below";
    case "book":
      return /book|reserve|appointment/i.test(input.evidence.callToAction)
        ? input.evidence.callToAction
        : "Find out more";
    case "visit":
      return /visit|shop|view|see|browse/i.test(input.evidence.callToAction)
        ? input.evidence.callToAction
        : "See more";
    default:
      return "Learn more";
  }
}

async function createContentSet(input: {
  plan: AutopilotPlan;
  brand: {
    id: string;
    workspace_id: string;
    name: string;
    short_description: string | null;
    default_call_to_action: string | null;
  };
  userId: string;
  slot: Date;
  connections: Array<{ provider: Provider; id: string }>;
  varietyAssignment?: PlanVarietyAssignment;
  evidenceOpportunity: AutopilotEvidenceOpportunity;
  approvedAssetCount: number;
  isReel?: boolean;
  isTikTokSlideshow?: boolean;
  tikTokSlideshowTemplateId?: string;
  /** Optional backend business-intelligence prompt addendum (seasonal/sports/weather/learning). */
  timelyInstruction?: string | null;
}) {
  const admin = createSupabaseAdminClient();
  const slotKey = input.slot.toISOString().slice(0, 10);
  const idempotencyKey = `autopilot-plan:${input.plan.id}:${slotKey}`;
  const objective = input.evidenceOpportunity.objective;
  // Scan-derived audience guesses caused incorrect customer segments to leak
  // into posts. Until the user explicitly confirms one, use a neutral routing
  // description derived only from the selected verified subject.
  const audience =
    `People interested in ${input.evidenceOpportunity.subject}`.slice(0, 600);
  const varietyAssignment = input.varietyAssignment
    ? {
        ...input.varietyAssignment,
        contentPillar: input.evidenceOpportunity.contentPillar,
      }
    : undefined;
  const callToAction = callToActionForSlot({
    assignment: varietyAssignment,
    evidence: input.evidenceOpportunity,
  });
  const isReel = Boolean(input.isReel);
  const isTikTokSlideshow = Boolean(input.isTikTokSlideshow);
  // Batch GPU policy: when the flag is on and the fleet is configured, this
  // slot's supporting visuals are rendered on Modal instead of staying off.
  const gpuVisualsEnabled =
    isAutopilotGpuVisualsEnabled() && gpuConfigured("qwen-image-modal");
  const title = `${objective}: ${input.brand.name}`.slice(0, 160);
  const strategy = {
    businessType: input.plan.business_type,
    goals: input.plan.goals,
    voice: input.plan.brand_voice_override,
    objective,
    audience,
    isReel,
    isTikTokSlideshow,
    tikTokSlideshowTemplateId: input.tikTokSlideshowTemplateId ?? null,
    evidence: {
      opportunityId: input.evidenceOpportunity.id,
      source: input.evidenceOpportunity.source,
      type: input.evidenceOpportunity.evidenceType,
      topic: input.evidenceOpportunity.topic,
      confidence: input.evidenceOpportunity.confidence,
      sourceUrls: input.evidenceOpportunity.sourceUrls,
    },
    masterContent:
      "One original content opportunity adapted for every selected channel.",
    varietyAssignment: varietyAssignment ?? null,
  };
  const { data: masterProject, error: masterError } = await admin
    .from("creative_projects")
    .insert({
      workspace_id: input.brand.workspace_id,
      brand_id: input.brand.id,
      title,
      objective,
      offer: input.evidenceOpportunity.captionSeed,
      audience_override: audience,
      additional_instructions: [
        `Use this verified content opportunity: ${input.evidenceOpportunity.topic}. Evidence text: ${input.evidenceOpportunity.captionSeed}`,
        input.evidenceOpportunity.sourceUrls.length
          ? `First-party sources: ${input.evidenceOpportunity.sourceUrls.join(", ")}.`
          : "The source is the approved BrandForge business profile. Do not add unsupported details.",
        "Use only the supplied evidence. Never invent prices, offers, statistics, testimonials, customer results, products, people, premises or UI states.",
        autopilotVisualInstruction(gpuVisualsEnabled),
        "Do not use unconfirmed audience guesses stored on the brand profile.",
        varietyAssignment
          ? `Creative variety assignment: format=${varietyAssignment.creativeFormat}; pillar=${varietyAssignment.contentPillar}; hook=${varietyAssignment.hookStyle}; cta=${varietyAssignment.ctaType}; narrative=${varietyAssignment.narrativeType}; output=${varietyAssignment.platformOutputFormat}.`
          : "",
        input.timelyInstruction ?? "",
      ]
        .filter(Boolean)
        .join(" "),
      output_format: "INSTAGRAM_PORTRAIT",
      status: "QUEUED",
      created_by_user_id: input.userId,
    })
    .select("id")
    .single();
  if (masterError) throw masterError;

  const { data: contentSet, error: setError } = await admin
    .from("autopilot_content_sets")
    .insert({
      plan_id: input.plan.id,
      workspace_id: input.plan.workspace_id,
      brand_id: input.plan.brand_id,
      master_project_id: masterProject.id,
      scheduled_for: input.slot.toISOString(),
      strategy,
      idempotency_key: idempotencyKey,
    })
    .select("id")
    .single();
  if (setError) {
    await admin.from("creative_projects").delete().eq("id", masterProject.id);
    if (setError.code === "23505") return false;
    throw setError;
  }

  const slotConceptPlan = isAutopilotMultiConceptSelectionEnabled()
    ? planAutopilotSlotConcepts({
        workspaceId: input.plan.workspace_id,
        brandId: input.plan.brand_id,
        planId: input.plan.id,
        platform: input.connections[0]?.provider ?? "INSTAGRAM",
        objective,
        audience,
        productOrService: input.evidenceOpportunity.subject,
        preferredAssetIds: input.evidenceOpportunity.preferredAssetIds,
        approvedAssetCount: input.approvedAssetCount,
        websiteAssetCount: input.approvedAssetCount,
        aiMediaAllowed: false,
        approvalMode: input.plan.approval_required
          ? "ALWAYS_REQUIRE_APPROVAL"
          : "FULL_AUTOPILOT",
        contentPillar: input.evidenceOpportunity.contentPillar,
      })
    : null;

  for (const connection of input.connections) {
    const provider = connection.provider;
    const label = providerLabel(provider);
    const headline = input.evidenceOpportunity.headline.slice(0, 90);
    const caption = input.evidenceOpportunity.captionSeed.slice(0, 2200);
    const providerUsesReel = isReel && isReelCapableProvider(provider);
    const providerUsesTikTokSlideshow =
      !providerUsesReel && provider === "TIKTOK" && isTikTokSlideshow;
    const platformOutputFormat = providerUsesReel
      ? "short_reel"
      : providerUsesTikTokSlideshow
        ? "tiktok_slideshow"
        : provider === "INSTAGRAM" &&
            varietyAssignment?.platformOutputFormat === "instagram_carousel"
          ? "instagram_carousel"
          : "single_image";
    const creativeType = providerUsesReel
      ? "SHORT_REEL"
      : providerUsesTikTokSlideshow
        ? "TIKTOK_SLIDESHOW"
        : platformOutputFormat === "instagram_carousel"
          ? "CAROUSEL"
          : "IMAGE_POST";
    const outputFormat =
      providerUsesReel || providerUsesTikTokSlideshow
        ? "INSTAGRAM_STORY"
        : formatFor(provider);
    const { data: project, error: projectError } = await admin
      .from("creative_projects")
      .insert({
        workspace_id: input.brand.workspace_id,
        brand_id: input.brand.id,
        title: `${title} · ${label}`.slice(0, 160),
        objective,
        offer: input.brand.short_description ?? null,
        audience_override: audience,
        additional_instructions: [
          `Adapt the master Autopilot content for ${label}. Keep the strategy consistent, but use ${label}-appropriate copy and composition.`,
          `Verified topic: ${input.evidenceOpportunity.topic}. Verified evidence: ${input.evidenceOpportunity.captionSeed}`,
          input.evidenceOpportunity.sourceUrls.length
            ? `First-party sources: ${input.evidenceOpportunity.sourceUrls.join(", ")}.`
            : "Use only the approved business profile; do not infer missing facts.",
          "Write naturally for the platform, but do not introduce facts beyond the supplied evidence.",
          autopilotVisualInstruction(gpuVisualsEnabled),
          "Do not use unconfirmed audience guesses stored on the brand profile.",
          varietyAssignment
            ? `Creative variety assignment: format=${varietyAssignment.creativeFormat}; pillar=${varietyAssignment.contentPillar}; hook=${varietyAssignment.hookStyle}; cta=${varietyAssignment.ctaType}; narrative=${varietyAssignment.narrativeType}; output=${platformOutputFormat}.`
            : "",
          input.timelyInstruction ?? "",
        ]
          .filter(Boolean)
          .join(" "),
        output_format: outputFormat,
        creative_type: creativeType,
        platform: provider,
        platform_output_format: platformOutputFormat,
        status: "QUEUED",
        created_by_user_id: input.userId,
      })
      .select("id")
      .single();
    if (projectError) throw projectError;
    const { data: version, error: versionError } = await admin
      .from("creative_versions")
      .insert({
        project_id: project.id,
        version_number: 1,
        change_type: "AUTOPILOT_VARIANT",
        headline,
        supporting_copy: null,
        call_to_action: callToAction.slice(0, 40),
        caption,
        hashtags: [],
        creative_brief: {
          ...strategy,
          provider,
          headline,
          caption,
          sourceUrls: input.evidenceOpportunity.sourceUrls,
        },
        template_key:
          input.evidenceOpportunity.evidenceType === "PRODUCT" ||
          input.evidenceOpportunity.evidenceType === "SERVICE"
            ? "product-spotlight"
            : "educational-tip",
        render_options: {
          platform: provider,
          masterProjectId: masterProject.id,
        },
        generation_metadata: {
          autopilotPlanId: input.plan.id,
          contentSetId: contentSet.id,
          provider,
          varietyAssignment: varietyAssignment ?? null,
          evidenceOpportunity: strategy.evidence,
          platformOutputFormat,
          ...(slotConceptPlan
            ? {
                contentGenerationMode: "AUTOPILOT",
                conceptSelection: {
                  selectedConceptId: slotConceptPlan.selected.id,
                  selectionReason: slotConceptPlan.selectionReason,
                  whyThisPost: slotConceptPlan.whyThisPost,
                  fitReasons: slotConceptPlan.selected.fitReasons ?? [],
                  mediaStrategy: slotConceptPlan.selected.mediaStrategy,
                  contentPillar: input.evidenceOpportunity.contentPillar,
                  considered: slotConceptPlan.considered.map((concept) => ({
                    id: concept.id,
                    title: concept.title,
                    angle: concept.angle,
                    mediaStrategy: concept.mediaStrategy,
                    totalScore: concept.totalScore,
                  })),
                },
                deferredAiMedia: slotConceptPlan.deferredAiMedia,
              }
            : {}),
        },
        created_by_user_id: input.userId,
      })
      .select("id")
      .single();
    if (versionError) throw versionError;
    const postKey = `${idempotencyKey}:${provider}`;
    const { data: post, error: postError } = await admin
      .from("social_posts")
      .insert({
        workspace_id: input.plan.workspace_id,
        project_id: project.id,
        version_id: version.id,
        connection_id: connection.id,
        status: input.plan.approval_required ? "NEEDS_APPROVAL" : "SCHEDULED",
        caption,
        hashtags: [],
        scheduled_for: input.slot.toISOString(),
        is_autopilot: true,
        idempotency_key: postKey,
        metadata: {
          autopilotPlanId: input.plan.id,
          contentSetId: contentSet.id,
          provider,
          publisherReady: provider === "INSTAGRAM",
          varietyAssignment: varietyAssignment ?? null,
          evidenceOpportunity: strategy.evidence,
          platformOutputFormat,
        },
        created_by_user_id: input.userId,
      })
      .select("id")
      .single();
    if (postError) throw postError;
    const { error: variantError } = await admin
      .from("autopilot_content_variants")
      .insert({
        content_set_id: contentSet.id,
        provider,
        connection_id: connection.id,
        project_id: project.id,
        social_post_id: post.id,
      });
    if (variantError) throw variantError;
    const queued = await reserveAndQueueAutopilotGeneration({
      workspaceId: input.plan.workspace_id,
      brandId: input.plan.brand_id,
      projectId: project.id,
      userId: input.userId,
      planId: input.plan.id,
      provider,
      postIdempotencyKey: postKey,
      requestedImageModel: gpuVisualsEnabled
        ? AUTPILOT_BATCH_IMAGE_MODEL
        : undefined,
      ...(providerUsesTikTokSlideshow
        ? {
            requestedSlideshowTemplateId: input.tikTokSlideshowTemplateId,
            creditAction: "CAROUSEL_GENERATION" as const,
          }
        : {}),
    });
    if (queued.status === "CREDIT_BLOCKED") {
      const failureReason =
        "Autopilot needs more credits before it can generate this content.";
      await Promise.all([
        admin
          .from("social_posts")
          .update({ status: "FAILED", failure_reason: failureReason })
          .eq("id", post.id),
        admin
          .from("autopilot_content_variants")
          .update({ status: "FAILED" })
          .eq("content_set_id", contentSet.id)
          .eq("provider", provider),
      ]);
      await recordActivity(input.plan, "CREDIT_BLOCKED", failureReason, {
        contentSetId: contentSet.id,
        provider,
        idempotencyKey: queued.idempotencyKey,
      });
    }
  }
  await recordActivity(
    input.plan,
    "CONTENT_PLANNED",
    `Created one content opportunity for ${input.connections.map((item) => providerLabel(item.provider)).join(", ")}.`,
    { contentSetId: contentSet.id, scheduledFor: input.slot.toISOString() },
  );
  return true;
}

export async function planAutopilotPlan(
  planId: string,
  now = new Date(),
  options: { forceOne?: boolean } = {},
): Promise<AutopilotPlannerResult> {
  const admin = createSupabaseAdminClient();
  const { data: planData, error: planError } = await admin
    .from("autopilot_plans")
    .select("*")
    .eq("id", planId)
    .maybeSingle();
  if (planError) throw planError;
  const plan = planData as AutopilotPlan | null;
  if (!plan)
    return { planId, created: 0, skipped: 0, reason: "Plan not found" };
  if (plan.state !== "ACTIVE")
    return { planId, created: 0, skipped: 0, reason: "Plan is paused" };

  const [
    { data: brand, error: brandError },
    { data: selected, error: selectedError },
    { data: existing, error: existingError },
    { data: workspace, error: workspaceError },
    { data: productsServices, error: productsServicesError },
    { data: facts, error: factsError },
    { data: researchRuns, error: researchRunsError },
    { count: approvedAssetCount, error: approvedAssetsError },
  ] = await Promise.all([
    admin
      .from("brands")
      .select("id,workspace_id,name,short_description,default_call_to_action")
      .eq("id", plan.brand_id)
      .single(),
    admin
      .from("autopilot_plan_platforms")
      .select("provider,connection_id,social_connections(id,status)")
      .eq("plan_id", plan.id),
    admin
      .from("autopilot_content_sets")
      .select("scheduled_for,strategy")
      .eq("plan_id", plan.id)
      .gte("scheduled_for", now.toISOString()),
    admin
      .from("workspaces")
      .select("created_by_user_id")
      .eq("id", plan.workspace_id)
      .single(),
    admin
      .from("products_services")
      .select("id,type,name,description,url,image_asset_id")
      .eq("brand_id", plan.brand_id)
      .eq("is_active", true)
      .limit(80),
    admin
      .from("brand_facts")
      .select(
        "fact_type,key,value_text,value_json,confidence,approval_status,origin",
      )
      .eq("brand_id", plan.brand_id)
      .in("approval_status", ["CONFIRMED", "INFERRED"])
      .order("updated_at", { ascending: false })
      .limit(120),
    admin
      .from("business_research_runs")
      .select("result_summary")
      .eq("brand_id", plan.brand_id)
      .eq("status", "COMPLETED")
      .order("completed_at", { ascending: false })
      .limit(3),
    admin
      .from("assets")
      .select("id", { count: "exact", head: true })
      .eq("workspace_id", plan.workspace_id)
      .eq("brand_id", plan.brand_id)
      .eq("approval_status", "APPROVED")
      .eq("eligibility_status", "READY_TO_USE")
      .eq("do_not_use", false),
  ]);
  if (brandError) throw brandError;
  if (selectedError) throw selectedError;
  if (existingError) throw existingError;
  if (workspaceError) throw workspaceError;
  if (productsServicesError) throw productsServicesError;
  if (factsError) throw factsError;
  if (researchRunsError) throw researchRunsError;
  if (approvedAssetsError) throw approvedAssetsError;
  const evidenceOpportunities = buildAutopilotEvidenceOpportunities({
    brand: {
      name: brand!.name,
      shortDescription: brand!.short_description,
      defaultCallToAction: brand!.default_call_to_action,
    },
    productsServices: productsServices ?? [],
    facts: facts ?? [],
    researchRuns: researchRuns ?? [],
  });
  if (!evidenceOpportunities.length) {
    await recordActivity(
      plan,
      "RESEARCH_REQUIRED",
      "Autopilot needs an approved business description or verified offering before it can plan safe content.",
    );
    return {
      planId,
      created: 0,
      skipped: plan.posts_per_week,
      reason: "No verified content evidence",
    };
  }
  const connections = (selected ?? [])
    .filter(
      (item) =>
        item.connection_id &&
        item.social_connections &&
        (item.social_connections as { status?: string }).status === "ACTIVE",
    )
    .filter((item) => providers.includes(item.provider as Provider))
    .map((item) => ({
      provider: item.provider as Provider,
      id: item.connection_id!,
    }));
  if (!connections.length) {
    await recordActivity(
      plan,
      "CONNECTION_REQUIRED",
      "Autopilot needs an active selected social account before it can plan content.",
    );
    return {
      planId,
      created: 0,
      skipped: plan.posts_per_week,
      reason: "No active selected platforms",
    };
  }
  const desired = options.forceOne
    ? 1
    : Math.max(1, Math.min(7, plan.posts_per_week));
  const missing = options.forceOne
    ? 1
    : Math.max(0, desired - (existing ?? []).length);
  const occupied = (existing ?? []).map((item) => item.scheduled_for);
  let varietyAssignments: PlanVarietyAssignment[] = [];
  if (isCreativePlanVarietyEnabled() && missing > 0) {
    const recent = await getRecentCreativeHistory({
      workspaceId: plan.workspace_id,
      brandId: plan.brand_id,
      days: 60,
    });
    const history: VarietyCandidate[] = recent.map((record) => ({
      creativeFormat: record.creativeFormat,
      platformOutputFormat:
        record.platformOutputFormat as VarietyCandidate["platformOutputFormat"],
      narrativeType: record.narrativeType ?? undefined,
      templateId: record.templateFamily ?? undefined,
      assetIds: record.assetIds,
      visualSubject: record.visualSubject ?? undefined,
      contentPillar: record.contentPillar ?? undefined,
      hookStyle: record.hookStyle ?? undefined,
      ctaType: record.ctaType ?? undefined,
      usesAiVisual: record.usesAiVisual,
      usesScreenshot: record.usesScreenshot,
      slideSourceMix:
        typeof record.slideSourceMix === "string"
          ? record.slideSourceMix
          : undefined,
    }));
    varietyAssignments = assignPlanVariety({
      count: missing,
      platform: connections.some((item) => item.provider === "INSTAGRAM")
        ? "INSTAGRAM"
        : connections[0].provider === "TWITTER"
          ? "X"
          : connections[0].provider === "YOUTUBE"
            ? "TIKTOK"
            : connections[0].provider,
      goals: plan.goals,
      history,
    });
    const mix = validateCreativeMix(varietyAssignments);
    if (!mix.valid)
      throw new Error(
        `BrandForge could not create a varied weekly plan: ${mix.issues.join(", ")}.`,
      );
  }
  const hasReelCapableConnection = connections.some((c) =>
    isReelCapableProvider(c.provider),
  );
  const desiredReels = hasReelCapableConnection
    ? resolveAutopilotReelsPerWeek({
        postsPerWeek: plan.posts_per_week,
        contentPreferences: plan.content_preferences,
      })
    : 0;
  const existingReels = (existing ?? []).filter((item) => {
    const strat = (item as { strategy?: unknown }).strategy;
    return (
      Boolean(strat) &&
      typeof strat === "object" &&
      (strat as { isReel?: unknown }).isReel === true
    );
  }).length;
  const missingReels = Math.max(0, Math.min(missing, desiredReels - existingReels));
  const reelSlotIndices = selectReelSlotIndices({
    totalNewSlots: missing,
    reelsToSchedule: missingReels,
  });

  const hasTikTokConnection = connections.some((c) => c.provider === "TIKTOK");
  const desiredSlideshows = hasTikTokConnection
    ? resolveAutopilotTikTokSlideshowsPerWeek({
        postsPerWeek: plan.posts_per_week,
        contentPreferences: plan.content_preferences,
      })
    : 0;
  const existingSlideshows = (existing ?? []).filter((item) => {
    const strat = (item as { strategy?: unknown }).strategy;
    return (
      Boolean(strat) &&
      typeof strat === "object" &&
      (strat as { isTikTokSlideshow?: unknown }).isTikTokSlideshow === true
    );
  }).length;
  const missingSlideshows = Math.max(
    0,
    Math.min(missing, desiredSlideshows - existingSlideshows),
  );
  const slideshowSlotIndices = selectTikTokSlideshowSlotIndices({
    totalNewSlots: missing,
    slideshowsToSchedule: missingSlideshows,
    excludedIndices: reelSlotIndices,
  });

  // Backend business intelligence (seasonal / sports / weather / owner learning)
  // is injected into generation prompts. Fails safe: flag off, load failure, or
  // nothing meaningful all yield null, and the evidence-only prompt is used.
  const timelyInstruction =
    missing > 0
      ? await loadTimelyContextInstruction({
          database: admin,
          workspaceId: plan.workspace_id,
          brandId: plan.brand_id,
          now,
        })
      : null;

  let created = 0;
  const selectedTopics: string[] = [];
  for (let index = 0; index < missing; index += 1) {
    const slot = nextScheduleSlot({
      scheduleDays: plan.schedule_days?.length
        ? plan.schedule_days
        : scheduleDaysForFrequency(plan.posts_per_week),
      defaultPostTime: String(plan.default_post_time).slice(0, 5),
      timeZone: plan.timezone,
      occupied,
      after: now,
    });
    occupied.push(slot.toISOString());
    const evidenceOpportunity = selectAutopilotEvidenceOpportunity({
      opportunities: evidenceOpportunities,
      index,
      preferredPillar: varietyAssignments[index]?.contentPillar,
      recentTopics: selectedTopics,
    });
    if (!evidenceOpportunity) continue;
    selectedTopics.push(evidenceOpportunity.topic);
    const isTikTokSlideshow = slideshowSlotIndices.has(index);
    const tikTokSlideshowTemplateId = isTikTokSlideshow
      ? resolveAutopilotTikTokSlideshowTemplateId({
          contentPreferences: plan.content_preferences,
          evidenceType: evidenceOpportunity.evidenceType,
          narrativeType: varietyAssignments[index]?.narrativeType,
          slotIndex: index,
        })
      : undefined;
    if (
      await createContentSet({
        plan,
        brand: brand!,
        userId: workspace!.created_by_user_id,
        slot,
        connections,
        varietyAssignment: varietyAssignments[index],
        evidenceOpportunity,
        approvedAssetCount: approvedAssetCount ?? 0,
        isReel: reelSlotIndices.has(index),
        isTikTokSlideshow,
        tikTokSlideshowTemplateId,
        timelyInstruction,
      })
    )
      created += 1;
  }
  return { planId, created, skipped: missing - created };
}

export async function planAutopilotContent(now = new Date()) {
  const { data: plans, error } = await createSupabaseAdminClient()
    .from("autopilot_plans")
    .select("id")
    .eq("state", "ACTIVE");
  if (error) throw error;
  const results: AutopilotPlannerResult[] = [];
  for (const plan of plans ?? []) {
    try {
      results.push(await planAutopilotPlan(plan.id, now));
    } catch (error) {
      console.error("Autopilot planning failed", { planId: plan.id, error });
      results.push({
        planId: plan.id,
        created: 0,
        skipped: 0,
        reason: "Planning failed",
      });
    }
  }
  return results;
}
