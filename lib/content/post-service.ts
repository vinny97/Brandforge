import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { nextScheduleSlot } from "@/lib/content/scheduling";

const dayPresets: Record<number, number[]> = {
  1: [3],
  2: [2, 4],
  3: [1, 3, 5],
  4: [1, 2, 4, 5],
  5: [1, 2, 3, 4, 5],
  6: [1, 2, 3, 4, 5, 6],
  7: [0, 1, 2, 3, 4, 5, 6],
};

export function scheduleDaysForFrequency(postsPerWeek: number) {
  return dayPresets[postsPerWeek] ?? dayPresets[3];
}

export async function getOrCreateWorkspaceSettings(workspaceId: string) {
  const admin = createSupabaseAdminClient();
  const { data: existing, error } = await admin
    .from("workspace_settings")
    .select("*")
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  if (error) throw error;
  if (existing) return existing;
  const { data, error: insertError } = await admin
    .from("workspace_settings")
    .insert({ workspace_id: workspaceId })
    .select("*")
    .single();
  if (insertError) throw insertError;
  return data;
}

export async function ensureSocialPostForVersion(input: {
  workspaceId: string;
  projectId: string;
  versionId: string;
  caption: string;
  hashtags: string[];
  userId: string;
  forceApproval?: boolean;
}) {
  const admin = createSupabaseAdminClient();
  const { data: reusable, error: existingError } = await admin
    .from("social_posts")
    .select("*")
    .eq("project_id", input.projectId)
    .in("status", [
      "DRAFT",
      "NEEDS_APPROVAL",
      "APPROVED",
      "SCHEDULED",
      "FAILED",
    ])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (existingError) throw existingError;
  if (reusable) {
    const { data, error } = await admin
      .from("social_posts")
      .update({
        version_id: input.versionId,
        caption: input.caption,
        hashtags: input.hashtags,
        failure_reason:
          reusable.status === "FAILED" ? null : reusable.failure_reason,
        status: input.forceApproval
          ? "NEEDS_APPROVAL"
          : reusable.status === "FAILED"
            ? "DRAFT"
            : reusable.status,
        metadata: reusable.status === "FAILED" ? {} : reusable.metadata,
      })
      .eq("id", reusable.id)
      .select("*")
      .single();
    if (error) throw error;
    return data;
  }

  const settings = await getOrCreateWorkspaceSettings(input.workspaceId);
  let scheduledFor: string | null = null;
  let status = input.forceApproval
    ? "NEEDS_APPROVAL"
    : settings.autopilot_enabled
      ? settings.approval_required
        ? "NEEDS_APPROVAL"
        : "SCHEDULED"
      : "DRAFT";
  if (settings.autopilot_enabled && !input.forceApproval) {
    const { data: occupied } = await admin
      .from("social_posts")
      .select("scheduled_for")
      .eq("workspace_id", input.workspaceId)
      .not("scheduled_for", "is", null)
      .gte("scheduled_for", new Date().toISOString());
    scheduledFor = nextScheduleSlot({
      scheduleDays: settings.schedule_days,
      defaultPostTime: String(settings.default_post_time),
      timeZone: settings.timezone,
      occupied: (occupied ?? []).flatMap((item) =>
        item.scheduled_for ? [item.scheduled_for] : [],
      ),
    }).toISOString();
  }
  const { data: connection } = await admin
    .from("social_connections")
    .select("id")
    .eq("workspace_id", input.workspaceId)
    .eq("provider", "INSTAGRAM")
    .eq("status", "ACTIVE")
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (status === "SCHEDULED" && !scheduledFor) status = "DRAFT";
  const { data, error } = await admin
    .from("social_posts")
    .insert({
      workspace_id: input.workspaceId,
      project_id: input.projectId,
      version_id: input.versionId,
      connection_id: connection?.id ?? null,
      status,
      caption: input.caption,
      hashtags: input.hashtags,
      scheduled_for: scheduledFor,
      is_autopilot: settings.autopilot_enabled,
      created_by_user_id: input.userId,
    })
    .select("*")
    .single();
  if (error) throw error;
  return data;
}
