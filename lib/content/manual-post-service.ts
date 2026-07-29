import "server-only";

import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import {
  ensureSocialPostForVersion,
  getOrCreateWorkspaceSettings,
} from "@/lib/content/post-service";
import { zonedDateTimeToUtc } from "@/lib/content/scheduling";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function scheduleProjectPostForUser(input: {
  userId: string;
  projectId: string;
  scheduledFor: string;
}) {
  const admin = createSupabaseAdminClient();
  const { data: project, error } = await admin
    .from("creative_projects")
    .select("id,workspace_id,opportunity_id")
    .eq("id", input.projectId)
    .single();
  if (error) throw error;
  await requireWorkspaceAccess(input.userId, project.workspace_id, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);
  const { data: version, error: versionError } = await admin
    .from("creative_versions")
    .select("id,caption,hashtags")
    .eq("project_id", input.projectId)
    .order("version_number", { ascending: false })
    .limit(1)
    .single();
  if (versionError) throw versionError;
  const post = await ensureSocialPostForVersion({
    workspaceId: project.workspace_id,
    projectId: input.projectId,
    versionId: version.id,
    caption: version.caption,
    hashtags: version.hashtags,
    userId: input.userId,
  });
  const settings = await getOrCreateWorkspaceSettings(post.workspace_id);
  const scheduledFor = zonedDateTimeToUtc(
    input.scheduledFor,
    settings.timezone,
  );
  if (scheduledFor.getTime() < Date.now() + 5 * 60 * 1000)
    throw new Error("Choose a publishing time at least five minutes from now.");
  const needsApproval = settings.approval_required && !post.approved_at;
  const { error: updateError } = await admin
    .from("social_posts")
    .update({
      scheduled_for: scheduledFor.toISOString(),
      status: needsApproval ? "NEEDS_APPROVAL" : "SCHEDULED",
      is_autopilot: false,
      failure_reason: null,
    })
    .eq("id", post.id);
  if (updateError) throw updateError;
  if (project.opportunity_id) {
    const opportunityUpdate = await admin
      .from("opportunities")
      .update({ status: "SCHEDULED" })
      .eq("id", project.opportunity_id)
      .eq("status", "GENERATED");
    if (opportunityUpdate.error) throw opportunityUpdate.error;
    const event = await admin.from("usage_events").insert({
      workspace_id: post.workspace_id,
      user_id: input.userId,
      event_type: "OPPORTUNITY_SCHEDULED",
      quantity: 1,
      metadata: {
        opportunity_id: project.opportunity_id,
        project_id: input.projectId,
        scheduled_for: scheduledFor.toISOString(),
      },
    });
    if (event.error) throw event.error;
  }
  return {
    postId: post.id,
    status: needsApproval
      ? ("NEEDS_APPROVAL" as const)
      : ("SCHEDULED" as const),
    scheduledFor: scheduledFor.toISOString(),
    workspaceId: post.workspace_id,
  };
}
