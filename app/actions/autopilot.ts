"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/require-user";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { scheduleDaysForFrequency } from "@/lib/content/post-service";
import {
  AUTOPILOT_PROVIDERS,
  type AutopilotProvider,
} from "@/lib/autopilot/plans";
import { planAutopilotPlan } from "@/lib/content/autopilot-planner";
import {
  isAdaptiveAutopilotPolicyEnabled,
  isAdaptiveOnboardingEnabled,
} from "@/lib/config/features";
import { BusinessClassificationService } from "@/lib/content-intelligence/classification-service";
import {
  adaptiveAutopilotApprovalPolicy,
  suggestedAutopilotBusinessType,
} from "@/lib/content-intelligence/autopilot-policy";

const businessTypes = new Set([
  "SaaS",
  "Agency",
  "Ecommerce",
  "Local Business",
  "Creator",
  "Consultant",
  "Restaurant",
  "Gym",
  "Real Estate",
  "Healthcare",
  "Other",
]);
const goals = new Set([
  "Get more customers",
  "Drive website traffic",
  "Build trust",
  "Educate customers",
  "Launch products",
  "Generate leads",
  "Increase bookings",
  "Grow social following",
]);

function text(value: FormDataEntryValue | null, limit = 120) {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, limit);
}

function refresh(planId?: string) {
  revalidatePath("/app");
  revalidatePath("/app/autopilot");
  revalidatePath("/app/autopilot/setup");
  revalidatePath("/app/autopilot/edit");
  if (planId) revalidatePath(`/app/autopilot?plan=${planId}`);
}

async function accessiblePlan(planId: string) {
  const user = await requireUser();
  const admin = createSupabaseAdminClient();
  const { data: plan, error } = await admin
    .from("autopilot_plans")
    .select("*")
    .eq("id", planId)
    .single();
  if (error) throw error;
  await requireWorkspaceAccess(user.id, plan.workspace_id, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);
  return { user, admin, plan };
}

export async function createAutopilotDraft(brandId: string) {
  const user = await requireUser();
  const admin = createSupabaseAdminClient();
  const { data: brand, error } = await admin
    .from("brands")
    .select("id,workspace_id,onboarding_status")
    .eq("id", brandId)
    .single();
  if (error) throw error;
  await requireWorkspaceAccess(user.id, brand.workspace_id, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);
  if (!["REVIEW_REQUIRED", "COMPLETE"].includes(brand.onboarding_status))
    redirect(`/app/onboarding?brandId=${encodeURIComponent(brand.id)}`);
  const classification = isAdaptiveOnboardingEnabled()
    ? await new BusinessClassificationService(admin).get(brand.id)
    : null;
  const { data: existingPlan, error: existingPlanError } = await admin
    .from("autopilot_plans")
    .select("business_type")
    .eq("brand_id", brand.id)
    .maybeSingle();
  if (existingPlanError) throw existingPlanError;
  const suggestedBusinessType = existingPlan?.business_type
    ? null
    : suggestedAutopilotBusinessType(classification);
  const { data: plan, error: planError } = await admin
    .from("autopilot_plans")
    .upsert(
      {
        brand_id: brand.id,
        workspace_id: brand.workspace_id,
        created_by_user_id: user.id,
        ...(suggestedBusinessType
          ? { business_type: suggestedBusinessType }
          : {}),
      },
      { onConflict: "brand_id" },
    )
    .select("id")
    .single();
  if (planError) throw planError;
  redirect(`/app/autopilot/setup?plan=${plan.id}&step=1`);
}

export async function savePlanBusiness(planId: string, formData: FormData) {
  const { admin, plan } = await accessiblePlan(planId);
  const businessType = text(formData.get("businessType"));
  const selectedGoals = formData
    .getAll("goals")
    .map((value) => text(value))
    .filter((value) => goals.has(value));
  if (!businessTypes.has(businessType) || !selectedGoals.length)
    redirect(
      `/app/autopilot/setup?plan=${planId}&step=1&error=${encodeURIComponent("Choose a business type and at least one goal.")}`,
    );
  const { error } = await admin
    .from("autopilot_plans")
    .update({
      business_type: businessType,
      goals: selectedGoals,
      setup_step: Math.max(plan.setup_step, 2),
    })
    .eq("id", planId);
  if (error) throw error;
  redirect(`/app/autopilot/setup?plan=${planId}&step=2`);
}

export async function savePlanCadence(planId: string, formData: FormData) {
  const { admin, plan } = await accessiblePlan(planId);
  const frequency = Number(formData.get("postsPerWeek"));
  if (!Number.isInteger(frequency) || frequency < 1 || frequency > 7)
    redirect(
      `/app/autopilot/setup?plan=${planId}&step=2&error=${encodeURIComponent("Choose between one and seven posts per week.")}`,
    );
  const { error } = await admin
    .from("autopilot_plans")
    .update({
      posts_per_week: frequency,
      schedule_days: scheduleDaysForFrequency(frequency),
      setup_step: Math.max(plan.setup_step, 3),
    })
    .eq("id", planId);
  if (error) throw error;
  redirect(`/app/autopilot/setup?plan=${planId}&step=3`);
}

export async function savePlanPlatforms(planId: string, formData: FormData) {
  const { admin, plan } = await accessiblePlan(planId);
  const selected = formData
    .getAll("providers")
    .map((value) => String(value))
    .filter((value): value is AutopilotProvider =>
      AUTOPILOT_PROVIDERS.includes(value as AutopilotProvider),
    );
  if (!selected.length)
    redirect(
      `/app/autopilot/setup?plan=${planId}&step=3&error=${encodeURIComponent("Choose at least one connected platform.")}`,
    );
  const { data: connections, error: connectionError } = await admin
    .from("social_connections")
    .select("id,provider,status")
    .eq("workspace_id", plan.workspace_id)
    .in("provider", selected)
    .eq("status", "ACTIVE");
  if (connectionError) throw connectionError;
  const active = new Map(
    (connections ?? []).map((connection) => [
      connection.provider,
      connection.id,
    ]),
  );
  if (!selected.some((provider) => active.has(provider)))
    redirect(
      `/app/autopilot/setup?plan=${planId}&step=3&error=${encodeURIComponent("Connect at least one selected platform before continuing.")}`,
    );
  const { error: deleteError } = await admin
    .from("autopilot_plan_platforms")
    .delete()
    .eq("plan_id", planId);
  if (deleteError) throw deleteError;
  const { error } = await admin
    .from("autopilot_plan_platforms")
    .insert(
      selected.map((provider) => ({
        plan_id: planId,
        provider,
        connection_id: active.get(provider) ?? null,
      })),
    );
  if (error) throw error;
  await admin
    .from("autopilot_plans")
    .update({ setup_step: Math.max(plan.setup_step, 4) })
    .eq("id", planId);
  await admin.from("autopilot_activity_events").insert({
    plan_id: planId,
    workspace_id: plan.workspace_id,
    event_type: "PLATFORMS_UPDATED",
    message: `Selected ${selected.join(", ")} for this Weekly Plan.`,
  });
  redirect(`/app/autopilot/setup?plan=${planId}&step=4`);
}

export async function savePlanPublishing(planId: string, formData: FormData) {
  const { admin, plan } = await accessiblePlan(planId);
  const requestedApproval = formData.get("approvalRequired") !== "false";
  const classification = isAdaptiveAutopilotPolicyEnabled()
    ? await new BusinessClassificationService(admin).get(plan.brand_id)
    : null;
  const policy = isAdaptiveAutopilotPolicyEnabled()
    ? adaptiveAutopilotApprovalPolicy(classification)
    : null;
  const approvalRequired = policy?.requiresApproval ?? requestedApproval;
  const { error } = await admin
    .from("autopilot_plans")
    .update({
      approval_required: approvalRequired,
      setup_step: Math.max(plan.setup_step, 5),
    })
    .eq("id", planId);
  if (error) throw error;
  if (policy?.requiresApproval) {
    await admin.from("autopilot_activity_events").insert({
      plan_id: plan.id,
      workspace_id: plan.workspace_id,
      event_type: "APPROVAL_POLICY_APPLIED",
      message: policy.reason,
    });
  }
  redirect(`/app/autopilot/setup?plan=${planId}&step=5`);
}

export async function activateAutopilotPlan(planId: string) {
  const { admin, plan } = await accessiblePlan(planId);
  const { data: platforms, error: platformError } = await admin
    .from("autopilot_plan_platforms")
    .select("connection_id,social_connections(status)")
    .eq("plan_id", planId);
  if (platformError) throw platformError;
  const hasActive = (platforms ?? []).some(
    (platform) =>
      Boolean(platform.connection_id) &&
      (platform.social_connections as { status?: string } | null)?.status ===
        "ACTIVE",
  );
  if (!plan.business_type || !plan.goals?.length || !hasActive)
    redirect(
      `/app/autopilot/setup?plan=${planId}&step=5&error=${encodeURIComponent("Finish your business details and connect at least one platform before starting Autopilot.")}`,
    );
  const classification = isAdaptiveAutopilotPolicyEnabled()
    ? await new BusinessClassificationService(admin).get(plan.brand_id)
    : null;
  const policy = isAdaptiveAutopilotPolicyEnabled()
    ? adaptiveAutopilotApprovalPolicy(classification)
    : null;
  const { error } = await admin
    .from("autopilot_plans")
    .update({
      state: "ACTIVE",
      setup_step: 5,
      activated_at: new Date().toISOString(),
      paused_at: null,
      ...(policy?.requiresApproval ? { approval_required: true } : {}),
    })
    .eq("id", planId);
  if (error) throw error;
  if (policy?.requiresApproval) {
    await admin.from("autopilot_activity_events").insert({
      plan_id: plan.id,
      workspace_id: plan.workspace_id,
      event_type: "APPROVAL_POLICY_APPLIED",
      message: policy.reason,
    });
  }
  await admin
    .from("autopilot_activity_events")
    .insert({
      plan_id: planId,
      workspace_id: plan.workspace_id,
      event_type: "ACTIVATED",
      message: "Autopilot is active. We are preparing your first content.",
    });
  const planResult = await planAutopilotPlan(planId);
  refresh(planId);
  if (planResult.created === 0 && planResult.reason) {
    redirect(
      `/app/autopilot?plan=${planId}&activated=1&error=${encodeURIComponent(planResult.reason)}`,
    );
  }
  redirect(`/app/autopilot?plan=${planId}&activated=1`);
}

export async function setAutopilotPlanState(
  planId: string,
  state: "ACTIVE" | "PAUSED",
) {
  const { admin, plan } = await accessiblePlan(planId);
  const { error } = await admin
    .from("autopilot_plans")
    .update({
      state,
      paused_at: state === "PAUSED" ? new Date().toISOString() : null,
    })
    .eq("id", planId);
  if (error) throw error;
  await admin
    .from("autopilot_activity_events")
    .insert({
      plan_id: planId,
      workspace_id: plan.workspace_id,
      event_type: state === "PAUSED" ? "PAUSED" : "RESUMED",
      message:
        state === "PAUSED"
          ? "Autopilot is paused. Existing scheduled content remains in place."
          : "Autopilot resumed and is checking your schedule.",
    });
  if (state === "ACTIVE") await planAutopilotPlan(planId);
  refresh(planId);
}

export async function generateAutopilotContentNow(planId: string) {
  await accessiblePlan(planId);
  const result = await planAutopilotPlan(planId, new Date(), {
    forceOne: true,
  });
  refresh(planId);
  if (result.created === 0 && result.reason) {
    redirect(
      `/app/autopilot?plan=${planId}&error=${encodeURIComponent(result.reason)}`,
    );
  }
}

export async function savePlanPreferences(planId: string, formData: FormData) {
  const { admin } = await accessiblePlan(planId);
  const postsPerWeek = Number(formData.get("postsPerWeek"));
  const rawReels = formData.get("reelsPerWeek");
  const reelsPerWeek =
    rawReels === null || rawReels === ""
      ? postsPerWeek >= 2
        ? 1
        : 0
      : Math.max(0, Math.min(3, postsPerWeek, Math.round(Number(rawReels) || 0)));
  const rawSlideshows = formData.get("tiktokSlideshowsPerWeek");
  const tiktokSlideshowsPerWeek =
    rawSlideshows === null || rawSlideshows === ""
      ? postsPerWeek >= 2
        ? 1
        : 0
      : Math.max(
          0,
          Math.min(3, postsPerWeek, Math.round(Number(rawSlideshows) || 0)),
        );
  const rawSlideshowTemplate = text(
    formData.get("tiktokSlideshowTemplateId"),
    80,
  );
  const tiktokSlideshowTemplateId =
    rawSlideshowTemplate && rawSlideshowTemplate !== "auto"
      ? rawSlideshowTemplate
      : "auto";
  const defaultPostTime = text(formData.get("defaultPostTime"), 5);
  const timezone = text(formData.get("timezone"), 80);
  if (!Number.isInteger(postsPerWeek) || postsPerWeek < 1 || postsPerWeek > 7)
    redirect(
      `/app/autopilot/edit?plan=${planId}&error=${encodeURIComponent("Choose a valid posting frequency.")}`,
    );
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(defaultPostTime))
    redirect(
      `/app/autopilot/edit?plan=${planId}&error=${encodeURIComponent("Choose a valid posting time.")}`,
    );
  const { error } = await admin
    .from("autopilot_plans")
    .update({
      posts_per_week: postsPerWeek,
      schedule_days: scheduleDaysForFrequency(postsPerWeek),
      default_post_time: defaultPostTime,
      timezone,
      brand_voice_override: text(formData.get("brandVoice"), 160) || null,
      content_preferences: {
        notes: text(formData.get("contentPreferences"), 1000),
        reelsPerWeek,
        tiktokSlideshowsPerWeek,
        tiktokSlideshowTemplateId,
      },
    })
    .eq("id", planId);
  if (error) throw error;
  refresh(planId);
  redirect(`/app/autopilot/edit?plan=${planId}&saved=1`);
}
