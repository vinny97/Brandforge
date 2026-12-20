import "server-only";

import {
  resolvePublishingCapability,
  type CampaignFormat,
  type PublishingMode,
  type SocialConnectionStatus,
  type SocialProvider,
} from "@/lib/social/capabilities";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

type CampaignSlot = {
  id: string;
  workspace_id: string;
  campaign_id: string;
  campaign_channel_id: string;
  connection_id: string | null;
  scheduled_for: string;
  format: CampaignFormat;
  metadata: Record<string, unknown> | null;
  effective_publishing_mode: PublishingMode;
};

type CampaignChannel = {
  provider: SocialProvider;
  requested_publishing_mode: PublishingMode;
  connection_id: string | null;
  social_connections: { status?: string } | null;
};

function connectionStatus(value: unknown): SocialConnectionStatus {
  const status = String(value ?? "MISSING").toUpperCase();
  return [
    "MISSING",
    "PENDING",
    "ACTIVE",
    "FAILED",
    "EXPIRED",
    "DISABLED",
    "UNKNOWN",
  ].includes(status)
    ? (status as SocialConnectionStatus)
    : "UNKNOWN";
}

function postStatusFor(mode: PublishingMode) {
  if (mode === "APPROVAL") return "NEEDS_APPROVAL";
  if (mode === "AUTOPILOT") return "SCHEDULED";
  return "DRAFT";
}

function slotStatusFor(mode: PublishingMode) {
  if (mode === "APPROVAL") return "NEEDS_APPROVAL";
  if (mode === "AUTOPILOT") return "SCHEDULED";
  return "MATERIALIZED";
}

/** Links a completed Campaign creative to its operational social post. */
export async function ensureCampaignSocialPostForVersion(input: {
  slotId: string;
  projectId: string;
  versionId: string;
  caption: string;
  hashtags: string[];
  userId: string;
  forceApproval?: boolean;
}) {
  const admin = createSupabaseAdminClient();
  const { data: slotData, error: slotError } = await admin
    .from("campaign_execution_slots")
    .select(
      "id,workspace_id,campaign_id,campaign_channel_id,connection_id,scheduled_for,format,effective_publishing_mode,metadata",
    )
    .eq("id", input.slotId)
    .eq("project_id", input.projectId)
    .single();
  if (slotError) throw slotError;
  const slot = slotData as CampaignSlot;
  const { data: channelData, error: channelError } = await admin
    .from("campaign_channels")
    .select(
      "provider,requested_publishing_mode,connection_id,social_connections(status)",
    )
    .eq("id", slot.campaign_channel_id)
    .eq("campaign_id", slot.campaign_id)
    .single();
  if (channelError) throw channelError;
  const channel = channelData as CampaignChannel;
  const status = connectionStatus(channel.social_connections?.status);
  const capability = resolvePublishingCapability({
    provider: channel.provider,
    format: slot.format,
    requestedMode: slot.metadata?.weekly_original ? "APPROVAL" : channel.requested_publishing_mode,
    connection: {
      id: channel.connection_id ?? undefined,
      status,
      publisherAvailable:
        ["INSTAGRAM", "FACEBOOK"].includes(channel.provider) &&
        status === "ACTIVE",
    },
  });
  if (capability.state === "BLOCKED") {
    await admin
      .from("campaign_execution_slots")
      .update({ status: "BLOCKED", blocked_reason: capability.message })
      .eq("id", slot.id);
    throw new Error(capability.message);
  }
  const statusForPost = input.forceApproval
    ? "NEEDS_APPROVAL"
    : postStatusFor(capability.effectiveMode);
  const idempotencyKey = `campaign-post:${slot.id}`;
  const { data: existing, error: existingError } = await admin
    .from("social_posts")
    .select("id")
    .eq("idempotency_key", idempotencyKey)
    .maybeSingle();
  if (existingError) throw existingError;
  const socialPost = existing
    ? await admin
        .from("social_posts")
        .update({
          version_id: input.versionId,
          caption: input.caption,
          hashtags: input.hashtags,
          connection_id: channel.connection_id,
          status: statusForPost,
          scheduled_for:
            statusForPost === "SCHEDULED" ? slot.scheduled_for : null,
          campaign_id: slot.campaign_id,
          campaign_channel_id: slot.campaign_channel_id,
          format: slot.format,
          requested_publishing_mode: channel.requested_publishing_mode,
          effective_publishing_mode: capability.effectiveMode,
          metadata: {
            campaignExecutionSlotId: slot.id,
            provider: channel.provider,
          },
        })
        .eq("id", existing.id)
        .select("id")
        .single()
    : await admin
        .from("social_posts")
        .insert({
          workspace_id: slot.workspace_id,
          project_id: input.projectId,
          version_id: input.versionId,
          connection_id: channel.connection_id,
          status: statusForPost,
          caption: input.caption,
          hashtags: input.hashtags,
          scheduled_for:
            statusForPost === "SCHEDULED" ? slot.scheduled_for : null,
          is_autopilot: capability.effectiveMode === "AUTOPILOT",
          idempotency_key: idempotencyKey,
          campaign_id: slot.campaign_id,
          campaign_channel_id: slot.campaign_channel_id,
          format: slot.format,
          requested_publishing_mode: channel.requested_publishing_mode,
          effective_publishing_mode: capability.effectiveMode,
          metadata: {
            campaignExecutionSlotId: slot.id,
            provider: channel.provider,
          },
          created_by_user_id: input.userId,
        })
        .select("id")
        .single();
  if (socialPost.error) throw socialPost.error;
  const { error: slotUpdateError } = await admin
    .from("campaign_execution_slots")
    .update({
      creative_version_id: input.versionId,
      social_post_id: socialPost.data.id,
      status: input.forceApproval
        ? "NEEDS_APPROVAL"
        : slotStatusFor(capability.effectiveMode),
      effective_publishing_mode: capability.effectiveMode,
      blocked_reason: null,
      failure_code: null,
    })
    .eq("id", slot.id);
  if (slotUpdateError) throw slotUpdateError;
  return {
    socialPostId: socialPost.data.id,
    effectiveMode: capability.effectiveMode,
  };
}
