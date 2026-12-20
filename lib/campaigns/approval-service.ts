import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { reviewMemoryProjection } from "@/lib/campaigns/memory-contract";
import { upsertCampaignMemory } from "@/lib/campaigns/memory";
import { recordPatternUsageOutcome } from "@/lib/creative-intelligence/service";
import { recordOpportunityProjectOutcome } from "@/lib/opportunities/lifecycle";

type CampaignPostSlot = {
  id: string;
  workspace_id: string;
  brand_id: string;
  campaign_id: string;
  campaign_channel_id: string;
  campaign_item_id: string | null;
  scheduled_for: string;
};

async function getSlotForPost(postId: string) {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("campaign_execution_slots")
    .select(
      "id,workspace_id,brand_id,campaign_id,campaign_channel_id,campaign_item_id,scheduled_for",
    )
    .eq("social_post_id", postId)
    .maybeSingle();
  if (error) throw error;
  return { admin, slot: data as CampaignPostSlot | null };
}

async function recordCampaignReviewEvent(input: {
  workspaceId: string;
  brandId: string;
  campaignId: string;
  actorId: string;
  eventType: "CONTENT_APPROVED" | "CONTENT_REJECTED" | "CONTENT_CANCELLED";
  message: string;
  metadata: Record<string, string | null>;
}) {
  const { data, error } = await createSupabaseAdminClient()
    .from("campaign_activity_events")
    .insert({
      workspace_id: input.workspaceId,
      brand_id: input.brandId,
      campaign_id: input.campaignId,
      event_type: input.eventType,
      message: input.message,
      metadata: input.metadata,
      created_by_user_id: input.actorId,
    })
    .select("id")
    .single();
  if (error) throw error;
  return data;
}

/**
 * Shared post-approval projections used by both the standard approval action
 * and the weekly review RPC path so learning and memory stay consistent.
 */
export async function recordCampaignApprovalProjections(input: {
  database: SupabaseClient;
  workspaceId: string;
  brandId: string;
  campaignId: string;
  campaignChannelId: string | null;
  slotId: string;
  socialPostId: string;
  projectId: string | null;
  scheduledFor: string;
  actorId: string;
  sourceActivityEventId: string | null;
}) {
  if (input.projectId) {
    await recordOpportunityProjectOutcome({
      database: input.database,
      projectId: input.projectId,
      actorId: input.actorId,
      eventType: "OPPORTUNITY_APPROVED",
    }).catch(() => undefined);
    await recordOpportunityProjectOutcome({
      database: input.database,
      projectId: input.projectId,
      actorId: input.actorId,
      eventType: "OPPORTUNITY_SCHEDULED",
      status: "SCHEDULED",
      metadata: { scheduled_for: input.scheduledFor },
    }).catch(() => undefined);
  }
  const memory = reviewMemoryProjection({
    outcome: "APPROVED",
    campaignChannelId: input.campaignChannelId,
    socialPostId: input.socialPostId,
    executionSlotId: input.slotId,
    scheduledFor: input.scheduledFor,
  });
  await upsertCampaignMemory({
    workspaceId: input.workspaceId,
    brandId: input.brandId,
    campaignId: input.campaignId,
    campaignChannelId: input.campaignChannelId,
    ...memory,
    sourceActivityEventId: input.sourceActivityEventId,
    sourceSocialPostId: input.socialPostId,
    sourceExecutionSlotId: input.slotId,
  }).catch(() => undefined);
  if (input.projectId) {
    await recordPatternUsageOutcome({
      projectId: input.projectId,
      outcome: "SCHEDULED",
    }).catch(() => undefined);
  }
}

/**
 * Approving a Campaign post restores the time selected by its execution slot.
 * Returns false for legacy/non-Campaign posts so the existing approval path can
 * handle them unchanged.
 */
export async function approveCampaignPost(input: {
  postId: string;
  workspaceId: string;
  userId: string;
}) {
  const { admin, slot } = await getSlotForPost(input.postId);
  if (!slot) return false;
  if (slot.workspace_id !== input.workspaceId)
    throw new Error("Campaign post does not belong to this workspace.");
  const now = new Date().toISOString();
  const { data: approvedPost, error: postError } = await admin
    .from("social_posts")
    .update({
      approved_by_user_id: input.userId,
      approved_at: now,
      status: "SCHEDULED",
      scheduled_for: slot.scheduled_for,
      failure_reason: null,
    })
    .eq("id", input.postId)
    .eq("workspace_id", input.workspaceId)
    .eq("status", "NEEDS_APPROVAL")
    .select("id")
    .maybeSingle();
  if (postError) throw postError;
  if (!approvedPost)
    throw new Error("This Campaign post has already left the approval queue.");
  const { data: socialPost, error: socialPostError } = await admin
    .from("social_posts")
    .select("project_id")
    .eq("id", input.postId)
    .single();
  if (socialPostError) throw socialPostError;
  await recordOpportunityProjectOutcome({
    database: admin,
    projectId: socialPost.project_id,
    actorId: input.userId,
    eventType: "OPPORTUNITY_APPROVED",
  });
  await recordOpportunityProjectOutcome({
    database: admin,
    projectId: socialPost.project_id,
    actorId: input.userId,
    eventType: "OPPORTUNITY_SCHEDULED",
    status: "SCHEDULED",
    metadata: { scheduled_for: slot.scheduled_for },
  });
  const { error: slotError } = await admin
    .from("campaign_execution_slots")
    .update({
      status: "SCHEDULED",
      failure_code: null,
      blocked_reason: null,
    })
    .eq("id", slot.id)
    .eq("social_post_id", input.postId);
  if (slotError) throw slotError;
  const event = await recordCampaignReviewEvent({
    workspaceId: slot.workspace_id,
    brandId: slot.brand_id,
    campaignId: slot.campaign_id,
    actorId: input.userId,
    eventType: "CONTENT_APPROVED",
    message: "Campaign content approved and added to the publishing schedule.",
    metadata: {
      socialPostId: input.postId,
      executionSlotId: slot.id,
      scheduledFor: slot.scheduled_for,
    },
  });
  const memory = reviewMemoryProjection({
    outcome: "APPROVED",
    campaignChannelId: slot.campaign_channel_id,
    socialPostId: input.postId,
    executionSlotId: slot.id,
    scheduledFor: slot.scheduled_for,
  });
  await upsertCampaignMemory({
    workspaceId: slot.workspace_id,
    brandId: slot.brand_id,
    campaignId: slot.campaign_id,
    campaignChannelId: slot.campaign_channel_id,
    ...memory,
    sourceActivityEventId: event.id,
    sourceSocialPostId: input.postId,
    sourceExecutionSlotId: slot.id,
  });
  if (socialPost.project_id) {
    await recordPatternUsageOutcome({
      projectId: socialPost.project_id,
      outcome: "APPROVED",
    }).catch(() => undefined);
  }
  return true;
}

/** Cancels a Campaign post and its slot without deleting historical records. */
export async function cancelCampaignPost(input: {
  postId: string;
  workspaceId: string;
  userId: string;
  rejected: boolean;
}) {
  const { admin, slot } = await getSlotForPost(input.postId);
  if (!slot) return false;
  if (slot.workspace_id !== input.workspaceId)
    throw new Error("Campaign post does not belong to this workspace.");
  const now = new Date().toISOString();
  const reason = input.rejected
    ? "Rejected during campaign review."
    : "Cancelled by a workspace member.";
  const { data: cancelledPost, error: postError } = await admin
    .from("social_posts")
    .update({
      status: "CANCELLED",
      scheduled_for: null,
      failure_reason: reason,
    })
    .eq("id", input.postId)
    .eq("workspace_id", input.workspaceId)
    .not("status", "in", "(PUBLISHING,PUBLISHED,CANCELLED)")
    .select("id")
    .maybeSingle();
  if (postError) throw postError;
  if (!cancelledPost)
    throw new Error("This Campaign post can no longer be cancelled.");
  const { error: slotError } = await admin
    .from("campaign_execution_slots")
    .update({
      status: "CANCELLED",
      cancelled_at: now,
      user_modified_at: now,
      skip_reason: input.rejected
        ? "REJECTED_BY_USER"
        : "CANCELLED_BY_USER",
    })
    .eq("id", slot.id)
    .eq("social_post_id", input.postId);
  if (slotError) throw slotError;
  if (input.rejected && slot.campaign_item_id) {
    const { error: itemError } = await admin
      .from("campaign_items")
      .update({ status: "REJECTED" })
      .eq("id", slot.campaign_item_id);
    if (itemError) throw itemError;
  }
  const event = await recordCampaignReviewEvent({
    workspaceId: slot.workspace_id,
    brandId: slot.brand_id,
    campaignId: slot.campaign_id,
    actorId: input.userId,
    eventType: input.rejected ? "CONTENT_REJECTED" : "CONTENT_CANCELLED",
    message: input.rejected
      ? "Campaign content was rejected during review."
      : "Campaign content was cancelled.",
    metadata: {
      socialPostId: input.postId,
      executionSlotId: slot.id,
      scheduledFor: slot.scheduled_for,
    },
  });
  const memory = reviewMemoryProjection({
    outcome: input.rejected ? "REJECTED" : "CANCELLED",
    campaignChannelId: slot.campaign_channel_id,
    socialPostId: input.postId,
    executionSlotId: slot.id,
    scheduledFor: slot.scheduled_for,
  });
  await upsertCampaignMemory({
    workspaceId: slot.workspace_id,
    brandId: slot.brand_id,
    campaignId: slot.campaign_id,
    campaignChannelId: slot.campaign_channel_id,
    ...memory,
    sourceActivityEventId: event.id,
    sourceSocialPostId: input.postId,
    sourceExecutionSlotId: slot.id,
  });
  const { data: cancelledSocialPost } = await admin
    .from("social_posts")
    .select("project_id")
    .eq("id", input.postId)
    .maybeSingle();
  if (cancelledSocialPost?.project_id) {
    await recordPatternUsageOutcome({
      projectId: cancelledSocialPost.project_id,
      outcome: input.rejected ? "REJECTED" : "CANCELLED",
    }).catch(() => undefined);
  }
  return true;
}
