import "server-only";

import { cache } from "react";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  listWorkspacePosts,
  type WorkspacePost,
} from "@/lib/content/post-query";
import {
  formatDateKey,
  formatInTimeZone,
  nextScheduleSlot,
} from "@/lib/content/scheduling";
import { isOpportunityEngineV1Enabled } from "@/lib/config/features";
import { OpportunityStore } from "@/lib/opportunities/store";
import type { Opportunity } from "@/lib/opportunities/types";
import { isBusinessIntelligenceAvailableForWorkspace } from "@/lib/opportunities/rollout";

export type MissionSettings = {
  autopilot_enabled: boolean;
  approval_required: boolean;
  posts_per_week: number;
  schedule_days: number[];
  default_post_time: string;
  timezone: string;
};

export const getMissionSettings = cache(async (workspaceId: string) => {
  const { data } = await createSupabaseAdminClient()
    .from("workspace_settings")
    .select(
      "autopilot_enabled,approval_required,posts_per_week,schedule_days,default_post_time,timezone",
    )
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  return {
    autopilot_enabled: data?.autopilot_enabled ?? false,
    approval_required: data?.approval_required ?? true,
    posts_per_week: data?.posts_per_week ?? 3,
    schedule_days: data?.schedule_days ?? [1, 3, 5],
    default_post_time: String(data?.default_post_time ?? "09:00").slice(0, 5),
    timezone: data?.timezone ?? "Europe/London",
  } satisfies MissionSettings;
});

export const getMissionPosts = cache(async (workspaceId: string) =>
  listWorkspacePosts(workspaceId),
);

export const getActiveSocialConnections = cache(async (workspaceId: string) => {
  const { data } = await createSupabaseAdminClient()
    .from("social_connections")
    .select("id,provider,account_name")
    .eq("workspace_id", workspaceId)
    .eq("status", "ACTIVE")
    .order("updated_at", { ascending: false });
  return data ?? [];
});

export const getContentOpportunities = cache(
  async (workspaceId: string): Promise<Opportunity[]> => {
    if (!isOpportunityEngineV1Enabled()) return [];
    const admin = createSupabaseAdminClient();
    if (!(await isBusinessIntelligenceAvailableForWorkspace(admin, workspaceId)))
      return [];
    const { data: brand } = await admin
      .from("brands")
      .select("id")
      .eq("workspace_id", workspaceId)
      .in("onboarding_status", ["REVIEW_REQUIRED", "COMPLETE"])
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!brand) return [];
    try {
      return await new OpportunityStore(admin).listActive({
        brandId: brand.id,
        limit: 3,
        prioritizeNext24Hours: true,
      });
    } catch {
      return [];
    }
  },
);

export function postDateKey(post: WorkspacePost, timezone: string) {
  const date =
    post.status === "PUBLISHED" && post.published_at
      ? post.published_at
      : post.scheduled_for;
  return date ? formatDateKey(new Date(date), timezone) : null;
}

export function timelineDateKeys(timezone: string, count = 7) {
  const today = formatDateKey(new Date(), timezone);
  const cursor = new Date(`${today}T12:00:00Z`);
  return Array.from({ length: count }, (_, index) => {
    const day = new Date(cursor);
    day.setUTCDate(cursor.getUTCDate() + index);
    return day.toISOString().slice(0, 10);
  });
}

export type TimelineStatus = "published" | "scheduled" | "approval" | "empty";

export type HeroPriority =
  | "approval"
  | "connection"
  | "schedule"
  | "queue"
  | "healthy";

export function heroPriority(input: {
  approvals: number;
  hasConnectedSocialAccount: boolean;
  hasScheduledPost: boolean;
  hasContent: boolean;
}): HeroPriority {
  if (input.approvals > 0) return "approval";
  if (!input.hasConnectedSocialAccount) return "connection";
  if (!input.hasScheduledPost) return "schedule";
  if (!input.hasContent) return "queue";
  return "healthy";
}

export function timelineStatus(posts: WorkspacePost[]): TimelineStatus {
  if (posts.some((post) => post.status === "PUBLISHED")) return "published";
  if (posts.some((post) => ["SCHEDULED", "PUBLISHING"].includes(post.status)))
    return "scheduled";
  if (posts.some((post) => post.status === "NEEDS_APPROVAL")) return "approval";
  return "empty";
}

export function platformLabel(post: WorkspacePost) {
  const provider = post.provider.toLowerCase();
  const format = post.outputFormat.toLowerCase();
  if (format.includes("reel")) return `${provider} reel`;
  if (format.includes("carousel")) return `${provider} carousel`;
  if (format.includes("story")) return `${provider} story`;
  return provider;
}

export function nextAutopilotSlot(
  settings: MissionSettings,
  posts: WorkspacePost[],
) {
  if (!settings.autopilot_enabled) return null;
  try {
    return nextScheduleSlot({
      scheduleDays: settings.schedule_days,
      defaultPostTime: settings.default_post_time,
      timeZone: settings.timezone,
      occupied: posts
        .filter(
          (post) =>
            post.scheduled_for &&
            !["CANCELLED", "PUBLISHED"].includes(post.status),
        )
        .map((post) => post.scheduled_for!),
    });
  } catch {
    return null;
  }
}

export function relativeDayLabel(value: string, timezone: string) {
  return formatInTimeZone(value, timezone, {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}
