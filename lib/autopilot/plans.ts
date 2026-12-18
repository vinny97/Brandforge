import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { listWorkspacePosts } from "@/lib/content/post-query";
import { formatInTimeZone, nextScheduleSlot } from "@/lib/content/scheduling";

export const AUTOPILOT_PROVIDERS = [
  "INSTAGRAM",
  "TIKTOK",
  "LINKEDIN",
  "TWITTER",
  "YOUTUBE",
  "FACEBOOK",
] as const;
export type AutopilotProvider = (typeof AUTOPILOT_PROVIDERS)[number];

export function isAutopilotSchemaUnavailable(error: unknown) {
  return (
    error !== null &&
    typeof error === "object" &&
    "code" in error &&
    (error as { code?: string }).code === "PGRST205"
  );
}

export const providerLabels: Record<AutopilotProvider, string> = {
  INSTAGRAM: "Instagram",
  TIKTOK: "TikTok",
  LINKEDIN: "LinkedIn",
  TWITTER: "X",
  YOUTUBE: "YouTube",
  FACEBOOK: "Facebook",
};

/** Compatibility read for the Campaign represented by a legacy Weekly Plan. */
export async function getCampaignForAutopilotPlan(planId: string) {
  const { data, error } = await createSupabaseAdminClient()
    .from("autopilot_plans")
    .select("campaign_id,campaigns(id,status,name)")
    .eq("id", planId)
    .maybeSingle();
  if (isAutopilotSchemaUnavailable(error)) return null;
  if (error) throw error;
  return data?.campaigns ?? null;
}

export async function getPlanForBrand(brandId: string) {
  const admin = createSupabaseAdminClient();
  const { data: plan, error } = await admin
    .from("autopilot_plans")
    .select("*")
    .eq("brand_id", brandId)
    .maybeSingle();
  if (isAutopilotSchemaUnavailable(error)) return null;
  if (error) throw error;
  if (!plan) return null;
  const [
    { data: platforms, error: platformError },
    { data: activity, error: activityError },
  ] = await Promise.all([
    admin
      .from("autopilot_plan_platforms")
      .select("provider,connection_id,social_connections(status,account_name)")
      .eq("plan_id", plan.id)
      .order("provider"),
    admin
      .from("autopilot_activity_events")
      .select("id,event_type,message,metadata,created_at")
      .eq("plan_id", plan.id)
      .order("created_at", { ascending: false })
      .limit(20),
  ]);
  if (isAutopilotSchemaUnavailable(platformError))
    return { ...plan, platforms: [], activity: [] };
  if (platformError) throw platformError;
  if (activityError) throw activityError;
  return { ...plan, platforms: platforms ?? [], activity: activity ?? [] };
}

export async function getActivePlanForWorkspace(workspaceId: string) {
  const { data, error } = await createSupabaseAdminClient()
    .from("autopilot_plans")
    .select(
      "id,brand_id,state,posts_per_week,approval_required,timezone,brands(id,name)",
    )
    .eq("workspace_id", workspaceId)
    .eq("state", "ACTIVE")
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (isAutopilotSchemaUnavailable(error)) return null;
  if (error) throw error;
  return data;
}

export async function getPlanHealth(
  plan: NonNullable<Awaited<ReturnType<typeof getPlanForBrand>>>,
) {
  const posts = await listWorkspacePosts(plan.workspace_id);
  const planPosts = posts.filter(
    (post) => post.brandId === plan.brand_id && post.is_autopilot,
  );
  const selected = plan.platforms as Array<{
    provider: AutopilotProvider;
    connection_id: string | null;
    social_connections: { status?: string } | null;
  }>;
  const disconnected = selected.filter(
    (item) => item.social_connections?.status !== "ACTIVE",
  );
  const failed = planPosts.filter(
    (post) => post.status === "FAILED" || post.generationStatus === "FAILED",
  );
  const approvals = planPosts.filter(
    (post) => post.status === "NEEDS_APPROVAL",
  );
  const scheduled = planPosts
    .filter(
      (post) =>
        post.scheduled_for &&
        ["NEEDS_APPROVAL", "SCHEDULED", "PUBLISHING"].includes(post.status),
    )
    .sort(
      (a, b) =>
        new Date(a.scheduled_for!).getTime() -
        new Date(b.scheduled_for!).getTime(),
    );
  const generating = planPosts.some((post) =>
    ["QUEUED", "PROCESSING"].includes(post.generationStatus ?? ""),
  );
  const nextPublish =
    scheduled.find(
      (post) => new Date(post.scheduled_for!).getTime() >= Date.now(),
    ) ?? null;
  let nextGeneration: Date | null = null;
  if (plan.state === "ACTIVE") {
    try {
      nextGeneration = nextScheduleSlot({
        scheduleDays: plan.schedule_days,
        defaultPostTime: String(plan.default_post_time).slice(0, 5),
        timeZone: plan.timezone,
        occupied: scheduled.map((post) => post.scheduled_for!),
      });
    } catch {
      nextGeneration = null;
    }
  }
  const status =
    plan.state === "PAUSED"
      ? "Paused"
      : disconnected.length || failed.length || !scheduled.length
        ? "Needs attention"
        : generating
          ? "Preparing"
          : "Healthy";
  let scheduledUntilLabel = "";
  if (scheduled.length) {
    try {
      scheduledUntilLabel = `Everything scheduled until ${formatInTimeZone(scheduled[scheduled.length - 1].scheduled_for!, plan.timezone, { weekday: "long" })}.`;
    } catch {
      scheduledUntilLabel = `${scheduled.length} post${scheduled.length === 1 ? "" : "s"} scheduled.`;
    }
  }
  const detail = disconnected.length
    ? `${disconnected.map((item) => providerLabels[item.provider]).join(", ")} needs reconnecting.`
    : failed.length
      ? `${failed.length} item${failed.length === 1 ? " needs" : "s need"} attention.`
      : scheduled.length
        ? scheduledUntilLabel
        : "We are preparing your first content.";
  return {
    status,
    detail,
    posts: planPosts,
    approvals: approvals.length,
    scheduled: scheduled.length,
    nextPublish,
    nextGeneration,
    disconnected,
    generating,
  };
}
