import "server-only";

import {
  getFormatCapability,
  resolvePublishingCapability,
  type CampaignFormat,
  type PublishingMode,
  type SocialConnectionStatus,
  type SocialProvider,
} from "@/lib/social/capabilities";
import { reserveAndQueueCampaignGeneration } from "@/lib/campaigns/generation-job";
import { selectPatternForAutopilot } from "@/lib/creative-intelligence/service";
import { isCreativeIntelligenceEnabled } from "@/lib/config/features";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

type GenerationSlot = {
  id: string;
  workspace_id: string;
  brand_id: string;
  campaign_id: string;
  campaign_channel_id: string;
  campaign_item_id: string | null;
  connection_id: string | null;
  scheduled_for: string;
  format: string;
  effective_publishing_mode: PublishingMode;
  metadata: Record<string, unknown> | null;
};

type GenerationChannel = {
  id: string;
  provider: SocialProvider;
  connection_id: string | null;
  status: string;
  requested_publishing_mode: PublishingMode;
  strategy: Record<string, unknown> | null;
  social_connections: { status?: string } | null;
};

const connectionStatuses = new Set<SocialConnectionStatus>([
  "MISSING",
  "PENDING",
  "ACTIVE",
  "FAILED",
  "EXPIRED",
  "DISABLED",
  "UNKNOWN",
]);

function statusFor(value: unknown): SocialConnectionStatus {
  const status = String(
    value ?? "MISSING",
  ).toUpperCase() as SocialConnectionStatus;
  return connectionStatuses.has(status) ? status : "UNKNOWN";
}

async function activity(input: {
  slot: GenerationSlot;
  eventType: string;
  message: string;
  metadata?: Record<string, unknown>;
}) {
  await createSupabaseAdminClient()
    .from("campaign_activity_events")
    .insert({
      workspace_id: input.slot.workspace_id,
      brand_id: input.slot.brand_id,
      campaign_id: input.slot.campaign_id,
      event_type: input.eventType,
      message: input.message,
      metadata: {
        campaignExecutionSlotId: input.slot.id,
        ...(input.metadata ?? {}),
      },
    });
}

function slotText(slot: GenerationSlot, key: string, fallback: string) {
  const value = slot.metadata?.[key];
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

export type CampaignGenerationResult = {
  slotId: string;
  status: "QUEUED" | "BLOCKED" | "FAILED" | "SKIPPED";
  reason?: string;
};

/**
 * Claims a planning slot and sends only capability-supported static image work
 * through the existing credit reservation and generation worker pipeline.
 */
export async function materializeCampaignGenerationSlot(
  slotId: string,
): Promise<CampaignGenerationResult> {
  const admin = createSupabaseAdminClient();
  const { data: slotData, error: claimError } = await admin
    .from("campaign_execution_slots")
    .update({ status: "GENERATING" })
    .eq("id", slotId)
    .eq("status", "PROPOSED")
    .select("*")
    .maybeSingle();
  if (claimError) throw claimError;
  const slot = slotData as GenerationSlot | null;
  if (!slot)
    return {
      slotId,
      status: "SKIPPED",
      reason: "Slot is already being handled.",
    };

  try {
    const { data: channelData, error: channelError } = await admin
      .from("campaign_channels")
      .select(
        "id,provider,connection_id,status,requested_publishing_mode,strategy,social_connections(status)",
      )
      .eq("id", slot.campaign_channel_id)
      .eq("campaign_id", slot.campaign_id)
      .single();
    if (channelError) throw channelError;
    const channel = channelData as GenerationChannel;
    if (channel.status !== "ACTIVE") {
      await admin
        .from("campaign_execution_slots")
        .update({ status: "PROPOSED" })
        .eq("id", slot.id);
      return {
        slotId,
        status: "SKIPPED",
        reason: "Campaign channel is paused.",
      };
    }
    const format = slot.format as CampaignFormat;
    const connectionStatus = statusFor(channel.social_connections?.status);
    const capability = resolvePublishingCapability({
      provider: channel.provider,
      format,
      requestedMode: slot.metadata?.weekly_original ? "APPROVAL" : channel.requested_publishing_mode,
      connection: {
        id: channel.connection_id ?? undefined,
        status: connectionStatus,
        publisherAvailable:
          channel.provider === "INSTAGRAM" && connectionStatus === "ACTIVE",
      },
    });
    if (
      !getFormatCapability(channel.provider, format).canGenerate ||
      capability.state === "BLOCKED"
    ) {
      const reason =
        capability.state === "BLOCKED"
          ? capability.message
          : "Generation is not implemented for this platform and format yet.";
      await admin
        .from("campaign_execution_slots")
        .update({ status: "BLOCKED", blocked_reason: reason })
        .eq("id", slot.id);
      await activity({
        slot,
        eventType: "GENERATION_BLOCKED",
        message: reason,
        metadata: { provider: channel.provider },
      });
      return { slotId, status: "BLOCKED", reason };
    }
    const { data: campaign, error: campaignError } = await admin
      .from("campaigns")
      .select("name,objective,offer,description,created_by_user_id,status")
      .eq("id", slot.campaign_id)
      .single();
    if (campaignError) throw campaignError;
    if (campaign.status !== "ACTIVE") {
      await admin
        .from("campaign_execution_slots")
        .update({ status: "PROPOSED" })
        .eq("id", slot.id);
      return { slotId, status: "SKIPPED", reason: "Campaign is paused." };
    }
    const title = slotText(slot, "topic", campaign.name).slice(0, 160);
    const pattern =
      channel.provider === "INSTAGRAM" && isCreativeIntelligenceEnabled()
        ? await selectPatternForAutopilot({
            workspaceId: slot.workspace_id,
            brandId: slot.brand_id,
          })
        : null;
    const patternInstructions = pattern
      ? [
          `Create an original Instagram ${pattern.format === "CAROUSEL" ? "carousel" : "post"} using the approved ${pattern.name} pattern.`,
          `Structure only: ${pattern.description}`,
          `Hook approach: ${pattern.hookFormula}`,
          `Flow: ${pattern.narrativeStructure.join(" → ")}`,
          "Use only this brand's facts, approved assets and visual identity. Do not reuse competitor copy, assets, claims or composition.",
        ]
      : [];
    const { data: project, error: projectError } = await admin
      .from("creative_projects")
      .insert({
        workspace_id: slot.workspace_id,
        brand_id: slot.brand_id,
        campaign_id: slot.campaign_id,
        title,
        objective: campaign.objective,
        offer: campaign.offer ?? title,
        audience_override: campaign.description ?? null,
        additional_instructions: [
          `Campaign channel: ${channel.provider}.`,
          `Channel strategy: ${JSON.stringify(channel.strategy ?? {})}`,
          `Slot hook: ${slotText(slot, "hook", "Use a clear, on-brand hook.")}`,
          `Preview copy: ${slotText(slot, "copy", "")}`,
          ...patternInstructions,
        ]
          .filter(Boolean)
          .join("\n"),
        output_format: "INSTAGRAM_PORTRAIT",
        status: "QUEUED",
        created_by_user_id: campaign.created_by_user_id,
      })
      .select("id")
      .single();
    if (projectError) throw projectError;
    if (pattern) {
      await admin.from("creative_pattern_usages").insert({
        workspace_id: slot.workspace_id,
        brand_id: slot.brand_id,
        creative_pattern_id: pattern.id,
        project_id: project.id,
        outcome: "AUTOPILOT_QUEUED",
      });
    }
    const { error: projectLinkError } = await admin
      .from("campaign_execution_slots")
      .update({
        project_id: project.id,
        effective_publishing_mode: capability.effectiveMode,
      })
      .eq("id", slot.id)
      .eq("status", "GENERATING");
    if (projectLinkError) throw projectLinkError;
    if (slot.campaign_item_id) {
      const { error: itemLinkError } = await admin
        .from("campaign_items")
        .update({ project_id: project.id })
        .eq("id", slot.campaign_item_id)
        .eq("campaign_id", slot.campaign_id);
      if (itemLinkError) throw itemLinkError;
    }
    const queued = await reserveAndQueueCampaignGeneration({
      workspaceId: slot.workspace_id,
      brandId: slot.brand_id,
      projectId: project.id,
      userId: campaign.created_by_user_id,
      campaignChannelId: channel.id,
      slotId: slot.id,
      provider: channel.provider,
    });
    if (queued.status === "CREDIT_BLOCKED") {
      const reason =
        "Campaign needs more credits before this slot can generate.";
      await Promise.all([
        admin
          .from("creative_projects")
          .update({ status: "FAILED" })
          .eq("id", project.id),
        admin
          .from("campaign_execution_slots")
          .update({ status: "BLOCKED", blocked_reason: reason })
          .eq("id", slot.id),
      ]);
      await activity({ slot, eventType: "CREDIT_BLOCKED", message: reason });
      return { slotId, status: "BLOCKED", reason };
    }
    await admin
      .from("campaign_execution_slots")
      .update({
        generation_job_id: queued.jobId,
        credit_reservation_key: queued.idempotencyKey,
        effective_publishing_mode: capability.effectiveMode,
      })
      .eq("id", slot.id);
    await activity({
      slot,
      eventType: "GENERATION_QUEUED",
      message: `Queued ${channel.provider} static-image generation.`,
      metadata: { projectId: project.id, generationJobId: queued.jobId },
    });
    return { slotId, status: "QUEUED" };
  } catch (error) {
    const reason =
      error instanceof Error
        ? error.message
        : "Campaign generation could not be queued.";
    await admin
      .from("campaign_execution_slots")
      .update({
        status: "FAILED",
        failure_code: "MATERIALIZATION_FAILED",
        blocked_reason: null,
      })
      .eq("id", slot.id);
    await activity({
      slot,
      eventType: "GENERATION_QUEUE_FAILED",
      message: reason,
    });
    return { slotId, status: "FAILED", reason };
  }
}

export async function materializeDueCampaignGeneration(
  now = new Date(),
  lookAheadHours = 36,
) {
  const admin = createSupabaseAdminClient();
  const cutoff = new Date(now.getTime() + lookAheadHours * 60 * 60 * 1_000);
  const { data, error } = await admin
    .from("campaign_execution_slots")
    .select("id")
    .eq("status", "PROPOSED")
    .or(
      `scheduled_for.lte.${cutoff.toISOString()},and(effective_publishing_mode.eq.APPROVAL,scheduled_for.lte.${new Date(now.getTime() + 9 * 86400000).toISOString()})`,
    )
    .order("scheduled_for", { ascending: true })
    .limit(20);
  if (error) throw error;
  const results: CampaignGenerationResult[] = [];
  for (const slot of data ?? [])
    results.push(await materializeCampaignGenerationSlot(slot.id));
  return results;
}
