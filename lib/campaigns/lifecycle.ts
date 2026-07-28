import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { scheduleCampaignById } from "@/lib/campaigns/scheduler";

type LifecycleCampaign = {
  id: string;
  workspace_id: string;
  brand_id: string;
  status: string;
};

async function getCampaign(campaignId: string) {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("campaigns")
    .select("id,workspace_id,brand_id,status")
    .eq("id", campaignId)
    .single();
  if (error) throw error;
  return { admin, campaign: data as LifecycleCampaign };
}

async function activity(input: {
  campaign: LifecycleCampaign;
  actorId: string;
  eventType: string;
  message: string;
  metadata?: Record<string, unknown>;
}) {
  const { error } = await createSupabaseAdminClient()
    .from("campaign_activity_events")
    .insert({
      workspace_id: input.campaign.workspace_id,
      brand_id: input.campaign.brand_id,
      campaign_id: input.campaign.id,
      event_type: input.eventType,
      message: input.message,
      metadata: input.metadata ?? {},
      created_by_user_id: input.actorId,
    });
  if (error) throw error;
}

export async function pauseCampaign(input: {
  campaignId: string;
  workspaceId: string;
  actorId: string;
}) {
  const { admin, campaign } = await getCampaign(input.campaignId);
  if (campaign.workspace_id !== input.workspaceId)
    throw new Error("Campaign does not belong to this workspace.");
  if (campaign.status === "PAUSED") return { campaignId: campaign.id, paused: true };
  if (campaign.status !== "ACTIVE")
    throw new Error("Only active Campaigns can be paused.");
  const { error: campaignError } = await admin
    .from("campaigns")
    .update({ status: "PAUSED" })
    .eq("id", campaign.id)
    .eq("status", "ACTIVE");
  if (campaignError) throw campaignError;
  await activity({
    campaign,
    actorId: input.actorId,
    eventType: "PAUSED",
    message:
      "Campaign paused. Existing scheduled posts remain visible but will not publish automatically.",
  });
  return { campaignId: campaign.id, paused: true };
}

export async function resumeCampaign(input: {
  campaignId: string;
  workspaceId: string;
  actorId: string;
}) {
  const { admin, campaign } = await getCampaign(input.campaignId);
  if (campaign.workspace_id !== input.workspaceId)
    throw new Error("Campaign does not belong to this workspace.");
  if (campaign.status === "ACTIVE") return { campaignId: campaign.id, resumed: true, created: 0 };
  if (campaign.status !== "PAUSED")
    throw new Error("Only paused Campaigns can be resumed.");
  const { error: campaignError } = await admin
    .from("campaigns")
    .update({ status: "ACTIVE" })
    .eq("id", campaign.id)
    .eq("status", "PAUSED");
  if (campaignError) throw campaignError;
  const replenished = await scheduleCampaignById(campaign.id);
  await activity({
    campaign,
    actorId: input.actorId,
    eventType: "RESUMED",
    message: `Campaign resumed and its schedule was rechecked${replenished?.created ? `; ${replenished.created} future slot${replenished.created === 1 ? " was" : "s were"} added` : ""}.`,
    metadata: { replenishedSlots: replenished?.created ?? 0 },
  });
  return {
    campaignId: campaign.id,
    resumed: true,
    created: replenished?.created ?? 0,
  };
}

export async function setCampaignChannelPaused(input: {
  campaignId: string;
  campaignChannelId: string;
  workspaceId: string;
  actorId: string;
  paused: boolean;
}) {
  const { admin, campaign } = await getCampaign(input.campaignId);
  if (campaign.workspace_id !== input.workspaceId)
    throw new Error("Campaign does not belong to this workspace.");
  if (!input.paused && campaign.status !== "ACTIVE")
    throw new Error("Resume the Campaign before resuming a channel.");
  const expected = input.paused ? "ACTIVE" : "PAUSED";
  const next = input.paused ? "PAUSED" : "ACTIVE";
  const { data: channel, error } = await admin
    .from("campaign_channels")
    .update({ status: next })
    .eq("id", input.campaignChannelId)
    .eq("campaign_id", campaign.id)
    .eq("workspace_id", input.workspaceId)
    .eq("status", expected)
    .select("id,provider")
    .maybeSingle();
  if (error) throw error;
  if (!channel)
    throw new Error(
      input.paused
        ? "Only active Campaign channels can be paused."
        : "Only paused Campaign channels can be resumed.",
    );
  const replenished = input.paused
    ? null
    : await scheduleCampaignById(campaign.id);
  await activity({
    campaign,
    actorId: input.actorId,
    eventType: input.paused ? "CHANNEL_PAUSED" : "CHANNEL_RESUMED",
    message: `${channel.provider} was ${input.paused ? "paused" : "resumed"}${input.paused ? ". Existing scheduled posts remain visible." : ". Its schedule was rechecked."}`,
    metadata: {
      campaignChannelId: channel.id,
      provider: channel.provider,
      replenishedSlots: replenished?.created ?? 0,
    },
  });
  return { channelId: channel.id, paused: input.paused };
}
