"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/require-user";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  ensureSocialPostForVersion,
  getOrCreateWorkspaceSettings,
  scheduleDaysForFrequency,
} from "@/lib/content/post-service";
import { publishSocialPost } from "@/lib/social/instagram-publisher";
import { zonedDateTimeToUtc } from "@/lib/content/scheduling";
import {
  approveCampaignPost,
  cancelCampaignPost,
} from "@/lib/campaigns/approval-service";

function refreshPostViews(projectId?: string, campaignId?: string | null) {
  revalidatePath("/app");
  revalidatePath("/app/calendar");
  revalidatePath("/app/library");
  if (projectId) revalidatePath(`/app/projects/${projectId}`);
  if (campaignId) revalidatePath(`/app/campaigns/${campaignId}`);
}

async function accessiblePost(postId: string) {
  const user = await requireUser();
  const admin = createSupabaseAdminClient();
  const { data: post, error } = await admin
    .from("social_posts")
    .select("*")
    .eq("id", postId)
    .single();
  if (error) throw error;
  await requireWorkspaceAccess(user.id, post.workspace_id, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);
  return { user, admin, post };
}

async function postForProject(projectId: string) {
  const user = await requireUser();
  const admin = createSupabaseAdminClient();
  const { data: project, error } = await admin
    .from("creative_projects")
    .select("id,workspace_id,opportunity_id")
    .eq("id", projectId)
    .single();
  if (error) throw error;
  await requireWorkspaceAccess(user.id, project.workspace_id, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);
  const { data: version, error: versionError } = await admin
    .from("creative_versions")
    .select("id,caption,hashtags")
    .eq("project_id", projectId)
    .order("version_number", { ascending: false })
    .limit(1)
    .single();
  if (versionError) throw versionError;
  const post = await ensureSocialPostForVersion({
    workspaceId: project.workspace_id,
    projectId,
    versionId: version.id,
    caption: version.caption,
    hashtags: version.hashtags,
    userId: user.id,
  });
  return { user, admin, post, opportunityId: project.opportunity_id };
}

export async function scheduleProjectPost(
  projectId: string,
  formData: FormData,
) {
  const { user, admin, post, opportunityId } = await postForProject(projectId);
  const settings = await getOrCreateWorkspaceSettings(post.workspace_id);
  const scheduledFor = zonedDateTimeToUtc(
    String(formData.get("scheduledFor") ?? ""),
    settings.timezone,
  );
  if (scheduledFor.getTime() < Date.now() + 5 * 60 * 1000)
    throw new Error("Choose a publishing time at least five minutes from now.");
  const needsApproval = settings.approval_required && !post.approved_at;
  const { error } = await admin
    .from("social_posts")
    .update({
      scheduled_for: scheduledFor.toISOString(),
      status: needsApproval ? "NEEDS_APPROVAL" : "SCHEDULED",
      is_autopilot: false,
      failure_reason: null,
    })
    .eq("id", post.id);
  if (error) throw error;
  if (opportunityId) {
    const { error: opportunityError } = await admin
      .from("opportunities")
      .update({ status: "SCHEDULED" })
      .eq("id", opportunityId)
      .eq("status", "GENERATED");
    if (opportunityError) throw opportunityError;
    const { error: eventError } = await admin.from("usage_events").insert({
      workspace_id: post.workspace_id,
      user_id: user.id,
      event_type: "OPPORTUNITY_SCHEDULED",
      quantity: 1,
      metadata: {
        opportunity_id: opportunityId,
        project_id: projectId,
        scheduled_for: scheduledFor.toISOString(),
      },
    });
    if (eventError) throw eventError;
  }
  refreshPostViews(projectId);
  redirect(`/app/projects/${projectId}?post=scheduled`);
}

export async function approvePost(postId: string) {
  const { user, admin, post } = await accessiblePost(postId);
  if (post.status !== "NEEDS_APPROVAL")
    throw new Error("This post is not waiting for approval.");
  if (post.campaign_id) {
    const approved = await approveCampaignPost({
      postId: post.id,
      workspaceId: post.workspace_id,
      userId: user.id,
    });
    if (approved) {
      refreshPostViews(post.project_id, post.campaign_id);
      return;
    }
  }
  const { error } = await admin
    .from("social_posts")
    .update({
      approved_by_user_id: user.id,
      approved_at: new Date().toISOString(),
      status: post.scheduled_for ? "SCHEDULED" : "APPROVED",
      failure_reason: null,
    })
    .eq("id", post.id);
  if (error) throw error;
  refreshPostViews(post.project_id, post.campaign_id);
}

export async function cancelPost(postId: string) {
  const { user, admin, post } = await accessiblePost(postId);
  if (["PUBLISHING", "PUBLISHED"].includes(post.status))
    throw new Error("A publishing or published post cannot be cancelled.");
  if (post.campaign_id) {
    const cancelled = await cancelCampaignPost({
      postId: post.id,
      workspaceId: post.workspace_id,
      userId: user.id,
      rejected: false,
    });
    if (cancelled) {
      refreshPostViews(post.project_id, post.campaign_id);
      return;
    }
  }
  const { error } = await admin
    .from("social_posts")
    .update({ status: "CANCELLED", scheduled_for: null, failure_reason: null })
    .eq("id", post.id);
  if (error) throw error;
  refreshPostViews(post.project_id, post.campaign_id);
}

export async function rejectPost(postId: string) {
  const { user, post } = await accessiblePost(postId);
  if (post.status !== "NEEDS_APPROVAL")
    throw new Error("Only posts waiting for approval can be rejected.");
  if (!post.campaign_id)
    throw new Error("Only Campaign posts can be rejected from this queue.");
  const rejected = await cancelCampaignPost({
    postId: post.id,
    workspaceId: post.workspace_id,
    userId: user.id,
    rejected: true,
  });
  if (!rejected)
    throw new Error("This Campaign post no longer has an execution slot.");
  refreshPostViews(post.project_id, post.campaign_id);
}

export async function savePostCopy(postId: string, formData: FormData) {
  const { admin, post } = await accessiblePost(postId);
  if (["PUBLISHING", "PUBLISHED"].includes(post.status))
    throw new Error("Published copy cannot be changed.");
  const caption = String(formData.get("caption") ?? "").trim();
  const hashtags = String(formData.get("hashtags") ?? "")
    .split(/[\s,]+/)
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => (item.startsWith("#") ? item : `#${item}`));
  if (!caption || caption.length > 2200)
    throw new Error("Caption must be 1–2,200 characters.");
  const { error } = await admin
    .from("social_posts")
    .update({ caption, hashtags })
    .eq("id", post.id);
  if (error) throw error;
  refreshPostViews(post.project_id);
}

export async function publishPostNow(postId: string) {
  const { user, admin, post } = await accessiblePost(postId);
  if (!["APPROVED", "SCHEDULED", "FAILED"].includes(post.status)) {
    const { error } = await admin
      .from("social_posts")
      .update({
        status: "APPROVED",
        approved_by_user_id: user.id,
        approved_at: new Date().toISOString(),
      })
      .eq("id", post.id);
    if (error) throw error;
  }
  await publishSocialPost(post.id);
  refreshPostViews(post.project_id);
}

export async function saveWorkspaceAutomation(formData: FormData) {
  const user = await requireUser();
  const workspaceId = String(formData.get("workspaceId") ?? "");
  await requireWorkspaceAccess(user.id, workspaceId, ["OWNER", "ADMIN"]);
  const postsPerWeek = Number(formData.get("postsPerWeek") ?? 3);
  const defaultPostTime = String(formData.get("defaultPostTime") ?? "09:00");
  const timezone = String(formData.get("timezone") ?? "Europe/London");
  if (!Number.isInteger(postsPerWeek) || postsPerWeek < 1 || postsPerWeek > 7)
    throw new Error("Choose between one and seven posts per week.");
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(defaultPostTime))
    throw new Error("Choose a valid publishing time.");
  if (
    ![
      "Europe/London",
      "America/New_York",
      "America/Los_Angeles",
      "Australia/Sydney",
      "UTC",
    ].includes(timezone)
  )
    throw new Error("Choose a supported timezone.");
  const { error } = await createSupabaseAdminClient()
    .from("workspace_settings")
    .upsert({
      workspace_id: workspaceId,
      autopilot_enabled: formData.get("autopilotEnabled") === "true",
      approval_required: formData.get("approvalRequired") === "on",
      posts_per_week: postsPerWeek,
      schedule_days: scheduleDaysForFrequency(postsPerWeek),
      default_post_time: defaultPostTime,
      timezone,
    });
  if (error) throw error;
  revalidatePath("/app/settings");
  revalidatePath("/app");
  redirect("/app/settings?automation=saved");
}
