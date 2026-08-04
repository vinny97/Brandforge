import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { reserveAndQueueAutopilotGeneration } from "@/lib/content/autopilot-generation-job";
import { planAutopilotSlotConcepts } from "@/lib/content-generation";
import { isAutopilotMultiConceptSelectionEnabled } from "@/lib/config/features";
import { nextScheduleSlot } from "@/lib/content/scheduling";
import { scheduleDaysForFrequency } from "@/lib/content/post-service";
import { isCreativePlanVarietyEnabled } from "@/lib/config/features";
import { getRecentCreativeHistory } from "@/lib/creatives/history";
import {
  assignPlanVariety,
  validateCreativeMix,
  type PlanVarietyAssignment,
  type VarietyCandidate,
} from "@/lib/creatives/strategy";

const providers = [
  "INSTAGRAM",
  "TIKTOK",
  "LINKEDIN",
  "TWITTER",
  "YOUTUBE",
  "FACEBOOK",
] as const;
type Provider = (typeof providers)[number];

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

async function createContentSet(input: {
  plan: AutopilotPlan;
  brand: {
    id: string;
    workspace_id: string;
    name: string;
    short_description: string | null;
    target_audience: string | null;
    default_call_to_action: string | null;
  };
  userId: string;
  slot: Date;
  connections: Array<{ provider: Provider; id: string }>;
  varietyAssignment?: PlanVarietyAssignment;
}) {
  const admin = createSupabaseAdminClient();
  const slotKey = input.slot.toISOString().slice(0, 10);
  const idempotencyKey = `autopilot-plan:${input.plan.id}:${slotKey}`;
  const objective =
    input.varietyAssignment?.contentPillar ??
    input.plan.goals[0] ??
    "Build trust";
  const audience = input.brand.target_audience ?? "the right customers";
  const title = `${objective}: ${input.brand.name}`.slice(0, 160);
  const strategy = {
    businessType: input.plan.business_type,
    goals: input.plan.goals,
    voice: input.plan.brand_voice_override,
    objective,
    audience,
    masterContent:
      "One original content opportunity adapted for every selected channel.",
    varietyAssignment: input.varietyAssignment ?? null,
  };
  const { data: masterProject, error: masterError } = await admin
    .from("creative_projects")
    .insert({
      workspace_id: input.brand.workspace_id,
      brand_id: input.brand.id,
      title,
      objective,
      offer:
        input.brand.short_description ??
        `An on-brand idea for ${input.brand.name}.`,
      audience_override: audience,
      additional_instructions: [
        `Master Autopilot strategy. Business type: ${input.plan.business_type ?? "business"}. Goals: ${input.plan.goals.join(", ") || "build trust"}.`,
        input.varietyAssignment
          ? `Creative variety assignment: format=${input.varietyAssignment.creativeFormat}; pillar=${input.varietyAssignment.contentPillar}; hook=${input.varietyAssignment.hookStyle}; cta=${input.varietyAssignment.ctaType}; narrative=${input.varietyAssignment.narrativeType}; output=${input.varietyAssignment.platformOutputFormat}.`
          : "",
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
        aiMediaAllowed: false,
        approvalMode: input.plan.approval_required
          ? "ALWAYS_REQUIRE_APPROVAL"
          : "FULL_AUTOPILOT",
        contentPillar: input.varietyAssignment?.contentPillar,
      })
    : null;

  for (const connection of input.connections) {
    const provider = connection.provider;
    const label = providerLabel(provider);
    const headline = `${objective} for ${label}`.slice(0, 90);
    const caption =
      `${input.brand.name} is preparing a ${label}-ready post focused on ${objective.toLowerCase()}.`.slice(
        0,
        2200,
      );
    const platformOutputFormat =
      provider === "INSTAGRAM" &&
      input.varietyAssignment?.platformOutputFormat === "instagram_carousel"
        ? "instagram_carousel"
        : "single_image";
    const creativeType =
      platformOutputFormat === "instagram_carousel" ? "CAROUSEL" : "IMAGE_POST";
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
          input.varietyAssignment
            ? `Creative variety assignment: format=${input.varietyAssignment.creativeFormat}; pillar=${input.varietyAssignment.contentPillar}; hook=${input.varietyAssignment.hookStyle}; cta=${input.varietyAssignment.ctaType}; narrative=${input.varietyAssignment.narrativeType}; output=${platformOutputFormat}.`
            : "",
        ]
          .filter(Boolean)
          .join(" "),
        output_format: formatFor(provider),
        creative_type: creativeType,
        platform: provider,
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
        call_to_action: (
          input.brand.default_call_to_action ?? "Learn more"
        ).slice(0, 40),
        caption,
        hashtags: [],
        creative_brief: { ...strategy, provider, headline, caption },
        template_key: "educational-tip",
        render_options: {
          platform: provider,
          masterProjectId: masterProject.id,
        },
        generation_metadata: {
          autopilotPlanId: input.plan.id,
          contentSetId: contentSet.id,
          provider,
          varietyAssignment: input.varietyAssignment ?? null,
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
                  contentPillar:
                    input.varietyAssignment?.contentPillar ?? null,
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
          varietyAssignment: input.varietyAssignment ?? null,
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
  ] = await Promise.all([
    admin
      .from("brands")
      .select(
        "id,workspace_id,name,short_description,target_audience,default_call_to_action",
      )
      .eq("id", plan.brand_id)
      .single(),
    admin
      .from("autopilot_plan_platforms")
      .select("provider,connection_id,social_connections(id,status)")
      .eq("plan_id", plan.id),
    admin
      .from("autopilot_content_sets")
      .select("scheduled_for")
      .eq("plan_id", plan.id)
      .gte("scheduled_for", now.toISOString()),
    admin
      .from("workspaces")
      .select("created_by_user_id")
      .eq("id", plan.workspace_id)
      .single(),
  ]);
  if (brandError) throw brandError;
  if (selectedError) throw selectedError;
  if (existingError) throw existingError;
  if (workspaceError) throw workspaceError;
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
  let created = 0;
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
    if (
      await createContentSet({
        plan,
        brand: brand!,
        userId: workspace!.created_by_user_id,
        slot,
        connections,
        varietyAssignment: varietyAssignments[index],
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
