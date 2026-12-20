import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { recordCampaignApprovalProjections } from "@/lib/campaigns/approval-service";

/**
 * Applies the same learning/memory projections as the standard campaign
 * approval path after the weekly review RPC has atomically moved the post.
 */
export async function recordWeeklyReviewEffects(input: {
  workspaceId: string;
  userId: string;
  slotId: string;
  action: string;
}) {
  if (input.action !== "approve") return;
  const database = createSupabaseAdminClient();
  const { data: slot, error: slotError } = await database
    .from("campaign_execution_slots")
    .select(
      "id,workspace_id,brand_id,campaign_id,campaign_channel_id,social_post_id,scheduled_for",
    )
    .eq("id", input.slotId)
    .eq("workspace_id", input.workspaceId)
    .maybeSingle();
  if (slotError) throw slotError;
  if (!slot?.social_post_id) return;
  const { data: post, error: postError } = await database
    .from("social_posts")
    .select("id,project_id")
    .eq("id", slot.social_post_id)
    .eq("workspace_id", input.workspaceId)
    .maybeSingle();
  if (postError) throw postError;
  const { data: event, error: eventError } = await database
    .from("campaign_activity_events")
    .select("id")
    .eq("campaign_id", slot.campaign_id)
    .eq("event_type", "WEEKLY_REVIEW_APPROVE")
    .contains("metadata", {
      socialPostId: slot.social_post_id,
      slotId: slot.id,
    })
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (eventError) throw eventError;
  await recordCampaignApprovalProjections({
    database,
    workspaceId: slot.workspace_id,
    brandId: slot.brand_id,
    campaignId: slot.campaign_id,
    campaignChannelId: slot.campaign_channel_id,
    slotId: slot.id,
    socialPostId: slot.social_post_id,
    projectId: post?.project_id ?? null,
    scheduledFor: slot.scheduled_for,
    actorId: input.userId,
    sourceActivityEventId: event?.id ?? null,
  });
}
