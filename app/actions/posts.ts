"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/require-user";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { scheduleDaysForFrequency } from "@/lib/content/post-service";
import { publishSocialPost } from "@/lib/social/instagram-publisher";
import { scheduleProjectPostForUser } from "@/lib/content/manual-post-service";
import { recordOpportunityProjectOutcome } from "@/lib/opportunities/lifecycle";
import {
  CONTENT_OUTCOMES,
  recordContentOutcomeFeedback,
  type ContentOutcome,
} from "@/lib/content-intelligence/outcome-feedback";
import { isAdaptiveOutcomeFeedbackEnabled } from "@/lib/config/features";
import {
  approveCampaignPost,
  cancelCampaignPost,
} from "@/lib/campaigns/approval-service";
import {
  recordPatternPerformanceFromProject,
  recordPatternUsageOutcome,
} from "@/lib/creative-intelligence/service";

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

export async function scheduleProjectPost(
  projectId: string,
  formData: FormData,
) {
  const user = await requireUser();
  await scheduleProjectPostForUser({
    userId: user.id,
    projectId,
    scheduledFor: String(formData.get("scheduledFor") ?? ""),
  });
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
  await recordOpportunityProjectOutcome({
    database: admin,
    projectId: post.project_id,
    actorId: user.id,
    eventType: "OPPORTUNITY_APPROVED",
  });
  if (post.scheduled_for)
    await recordOpportunityProjectOutcome({
      database: admin,
      projectId: post.project_id,
      actorId: user.id,
      eventType: "OPPORTUNITY_SCHEDULED",
      status: "SCHEDULED",
      metadata: { scheduled_for: post.scheduled_for },
    });
  if (post.project_id) {
    await recordPatternUsageOutcome({
      projectId: post.project_id,
      outcome: post.scheduled_for ? "SCHEDULED" : "APPROVED",
    }).catch(() => undefined);
  }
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

function metricValue(value: FormDataEntryValue | null) {
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 1_000_000_000)
    throw new Error("Performance metrics must be whole, non-negative numbers.");
  return parsed;
}

export async function recordPostOutcome(postId: string, formData: FormData) {
  if (!isAdaptiveOutcomeFeedbackEnabled())
    throw new Error(
      "Post outcome feedback is not enabled for this workspace yet.",
    );
  const { user, admin, post } = await accessiblePost(postId);
  if (post.status !== "PUBLISHED")
    throw new Error("Record an outcome after the post has been published.");
  const outcome = String(formData.get("outcome") ?? "") as ContentOutcome;
  if (!CONTENT_OUTCOMES.includes(outcome))
    throw new Error("Choose how this post performed.");
  const notes = String(formData.get("notes") ?? "").trim();
  if (notes.length > 1000)
    throw new Error("Notes must be 1,000 characters or fewer.");
  const metrics = Object.fromEntries(
    ["reach", "impressions", "engagements", "clicks"]
      .map((key) => [key, metricValue(formData.get(key))] as const)
      .filter((entry): entry is readonly [string, number] => entry[1] !== null),
  );
  const [
    { data: project, error: projectError },
    { data: version, error: versionError },
  ] = await Promise.all([
    admin
      .from("creative_projects")
      .select("brand_id")
      .eq("id", post.project_id)
      .eq("workspace_id", post.workspace_id)
      .single(),
    admin
      .from("creative_versions")
      .select("creative_brief,template_key")
      .eq("id", post.version_id)
      .single(),
  ]);
  if (projectError) throw projectError;
  if (versionError) throw versionError;
  const brief =
    version.creative_brief && typeof version.creative_brief === "object"
      ? (version.creative_brief as Record<string, unknown>)
      : {};
  const textField = (key: string) =>
    typeof brief[key] === "string" ? brief[key] : null;
  await recordContentOutcomeFeedback({
    database: admin,
    workspaceId: post.workspace_id,
    brandId: project.brand_id,
    socialPostId: post.id,
    projectId: post.project_id,
    creativeVersionId: post.version_id,
    outcome,
    metrics,
    notes: notes || null,
    contentGoal: textField("contentGoal"),
    contentPillar: textField("contentPillar"),
    creativeFormat: textField("creativeFormat"),
    templateKey: version.template_key,
    userId: user.id,
  });
  await admin.from("brand_learning_events").insert({
    brand_id: project.brand_id,
    project_id: post.project_id,
    creative_version_id: post.version_id,
    event_type: "PERFORMANCE_RECORDED",
    reason: notes || null,
    metadata: { outcome, metrics, socialPostId: post.id },
    created_by_user_id: user.id,
  });
  if (post.project_id) {
    await recordPatternPerformanceFromProject({
      projectId: post.project_id,
    }).catch(() => undefined);
  }
  refreshPostViews(post.project_id, post.campaign_id);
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
    await recordOpportunityProjectOutcome({
      database: admin,
      projectId: post.project_id,
      actorId: user.id,
      eventType: "OPPORTUNITY_APPROVED",
    });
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
