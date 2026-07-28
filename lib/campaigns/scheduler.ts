import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { campaignExecutionSlotKey } from "@/lib/campaigns/execution-slot-contract";
import { planRecurringSlotCandidates } from "@/lib/campaigns/schedule-planner";
import { formatDateKey } from "@/lib/content/scheduling";
import {
  CAMPAIGN_FORMATS,
  resolvePublishingCapability,
  type CampaignFormat,
  type PublishingMode,
  type SocialConnectionStatus,
  type SocialProvider,
} from "@/lib/social/capabilities";

const futureSlotStatuses = new Set([
  "PROPOSED",
  "MATERIALIZED",
  "QUEUED",
  "GENERATING",
  "NEEDS_APPROVAL",
  "SCHEDULED",
]);

type CampaignRow = {
  id: string;
  workspace_id: string;
  brand_id: string;
  scheduling_priority: number;
};

type ChannelRow = {
  id: string;
  workspace_id: string;
  brand_id: string;
  campaign_id: string;
  provider: SocialProvider;
  connection_id: string | null;
  status: string;
  requested_publishing_mode: PublishingMode;
  effective_publishing_mode: PublishingMode;
  capability_reason: string | null;
  formats: string[];
  cadence: Record<string, unknown> | null;
  strategy: Record<string, unknown> | null;
  timezone: string | null;
  schedule_revision: number;
  social_connections: { status?: string } | null;
};

type SlotRow = {
  campaign_channel_id: string;
  connection_id: string | null;
  scheduled_for: string;
  local_schedule_key: string;
  status: string;
  user_modified_at: string | null;
};

export type CampaignSchedulerResult = {
  campaignId: string;
  created: number;
  skipped: number;
  blocked: number;
  reason?: string;
};

function socialStatus(value: unknown): SocialConnectionStatus {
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

function formatFor(channel: ChannelRow): CampaignFormat | null {
  const format = channel.formats?.[0];
  return CAMPAIGN_FORMATS.includes(format as CampaignFormat)
    ? (format as CampaignFormat)
    : null;
}

async function recordCampaignActivity(input: {
  campaign: CampaignRow;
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
    });
  if (error) console.warn("Campaign activity could not be recorded", error);
}

/**
 * Replenishes one Campaign's future planning slots. Slots are the only output:
 * this scheduler never creates a project, generation job, or social post.
 */
async function scheduleCampaign(input: {
  campaign: CampaignRow;
  channels: ChannelRow[];
  slots: SlotRow[];
  accountOccupied: Map<string, string[]>;
  workspaceTimezone: string;
  now: Date;
}) {
  const admin = createSupabaseAdminClient();
  let created = 0;
  let skipped = 0;
  let blocked = 0;
  for (const channel of input.channels) {
    if (channel.status !== "ACTIVE") {
      skipped += 1;
      continue;
    }
    const format = formatFor(channel);
    if (!format) {
      blocked += 1;
      await Promise.all([
        admin
          .from("campaign_channels")
          .update({
            status: "BLOCKED",
            capability_reason:
              "Campaign channel has no supported content format.",
          })
          .eq("id", channel.id),
        admin
          .from("campaign_execution_slots")
          .update({
            status: "BLOCKED",
            blocked_reason: "Campaign channel has no supported content format.",
          })
          .eq("campaign_channel_id", channel.id)
          .eq("status", "PROPOSED"),
      ]);
      continue;
    }
    const status = socialStatus(channel.social_connections?.status);
    const capability = resolvePublishingCapability({
      provider: channel.provider,
      format,
      requestedMode: channel.requested_publishing_mode,
      connection: {
        id: channel.connection_id ?? undefined,
        status,
        publisherAvailable:
          ["INSTAGRAM", "FACEBOOK"].includes(channel.provider) && status === "ACTIVE",
      },
    });
    if (capability.state === "BLOCKED") {
      blocked += 1;
      await Promise.all([
        admin
          .from("campaign_channels")
          .update({
            status: "BLOCKED",
            effective_publishing_mode: capability.effectiveMode,
            capability_reason: capability.message,
          })
          .eq("id", channel.id),
        admin
          .from("campaign_execution_slots")
          .update({ status: "BLOCKED", blocked_reason: capability.message })
          .eq("campaign_channel_id", channel.id)
          .eq("status", "PROPOSED"),
      ]);
      await recordCampaignActivity({
        campaign: input.campaign,
        eventType: "CHANNEL_BLOCKED",
        message: `${channel.provider} cannot be scheduled until its capability issue is resolved.`,
        metadata: { campaignChannelId: channel.id, code: capability.code },
      });
      continue;
    }
    if (
      channel.effective_publishing_mode !== capability.effectiveMode ||
      channel.capability_reason !==
        (capability.state === "ALLOWED" ? null : capability.message)
    ) {
      await admin
        .from("campaign_channels")
        .update({
          effective_publishing_mode: capability.effectiveMode,
          capability_reason:
            capability.state === "ALLOWED" ? null : capability.message,
        })
        .eq("id", channel.id);
      await admin
        .from("campaign_execution_slots")
        .update({ effective_publishing_mode: capability.effectiveMode })
        .eq("campaign_channel_id", channel.id)
        .eq("status", "PROPOSED");
    }

    const existing = input.slots
      .filter((slot) => slot.campaign_channel_id === channel.id)
      .map((slot) => ({
        scheduledFor: slot.scheduled_for,
        localScheduleKey: slot.local_schedule_key,
        status: slot.status,
        userModifiedAt: slot.user_modified_at,
      }));
    const occupied = channel.connection_id
      ? (input.accountOccupied.get(channel.connection_id) ?? [])
      : [];
    const timezone = channel.timezone ?? input.workspaceTimezone;
    const plan = planRecurringSlotCandidates({
      cadence: channel.cadence,
      timezone,
      existing,
      accountOccupied: occupied,
      now: input.now,
    });
    if (!plan.candidates.length) continue;
    const payload = plan.candidates.map((candidate) => ({
      workspace_id: input.campaign.workspace_id,
      brand_id: input.campaign.brand_id,
      campaign_id: input.campaign.id,
      campaign_channel_id: channel.id,
      connection_id: channel.connection_id,
      scheduled_for: candidate.scheduledFor.toISOString(),
      local_schedule_date: formatDateKey(candidate.scheduledFor, timezone),
      local_schedule_key: candidate.localScheduleKey,
      slot_revision: channel.schedule_revision,
      idempotency_key: campaignExecutionSlotKey({
        campaignChannelId: channel.id,
        localScheduleKey: candidate.localScheduleKey,
        slotRevision: channel.schedule_revision,
      }),
      status: "PROPOSED",
      format,
      effective_publishing_mode: capability.effectiveMode,
      metadata: {
        source: "UNIFIED_CAMPAIGN_SCHEDULER",
        strategy: channel.strategy ?? {},
        timezone,
        capability: {
          state: capability.state,
          code: capability.code,
          requestedMode: capability.requestedMode,
          effectiveMode: capability.effectiveMode,
        },
      },
    }));
    const { data, error } = await admin
      .from("campaign_execution_slots")
      .upsert(payload, {
        ignoreDuplicates: true,
      })
      .select("scheduled_for");
    if (error) throw error;
    const inserted = data ?? [];
    created += inserted.length;
    if (channel.connection_id && inserted.length) {
      const dates = input.accountOccupied.get(channel.connection_id) ?? [];
      dates.push(...inserted.map((slot) => slot.scheduled_for));
      input.accountOccupied.set(channel.connection_id, dates);
    }
  }
  if (created)
    await recordCampaignActivity({
      campaign: input.campaign,
      eventType: "SLOTS_REPLENISHED",
      message: `Added ${created} future execution slot${created === 1 ? "" : "s"}.`,
      metadata: { created, blocked, skipped },
    });
  return { campaignId: input.campaign.id, created, skipped, blocked };
}

export async function scheduleActiveCampaigns(
  now = new Date(),
  campaignId?: string,
) {
  const admin = createSupabaseAdminClient();
  const [
    { data: campaigns, error: campaignError },
    { data: workspaces, error: workspaceError },
  ] = await Promise.all([
    (campaignId
      ? admin
          .from("campaigns")
          .select("id,workspace_id,brand_id,scheduling_priority")
          .eq("status", "ACTIVE")
          .eq("id", campaignId)
      : admin
      .from("campaigns")
      .select("id,workspace_id,brand_id,scheduling_priority")
      .eq("status", "ACTIVE")
      .order("scheduling_priority", { ascending: false })
      .order("updated_at", { ascending: true })),
    admin.from("workspaces").select("id,default_timezone"),
  ]);
  if (campaignError) throw campaignError;
  if (workspaceError) throw workspaceError;
  const activeCampaigns = (campaigns ?? []) as CampaignRow[];
  if (!activeCampaigns.length) return [] as CampaignSchedulerResult[];
  const campaignIds = activeCampaigns.map((campaign) => campaign.id);
  const [channelResult, slotResult, postResult] = await Promise.all([
    admin
      .from("campaign_channels")
      .select(
        "id,workspace_id,brand_id,campaign_id,provider,connection_id,status,requested_publishing_mode,effective_publishing_mode,capability_reason,formats,cadence,strategy,timezone,schedule_revision,social_connections(status)",
      )
      .in("campaign_id", campaignIds),
    admin
      .from("campaign_execution_slots")
      .select(
        "campaign_channel_id,connection_id,scheduled_for,local_schedule_key,status,user_modified_at",
      )
      .gte("scheduled_for", now.toISOString()),
    admin
      .from("social_posts")
      .select("connection_id,scheduled_for,status")
      .not("scheduled_for", "is", null)
      .gte("scheduled_for", now.toISOString()),
  ]);
  if (channelResult.error) throw channelResult.error;
  if (slotResult.error) throw slotResult.error;
  if (postResult.error) throw postResult.error;
  const channels = (channelResult.data ?? []) as ChannelRow[];
  const slots = (slotResult.data ?? []) as SlotRow[];
  const accountOccupied = new Map<string, string[]>();
  for (const slot of slots) {
    if (!futureSlotStatuses.has(slot.status)) continue;
    const connectionId = slot.connection_id;
    if (!connectionId) continue;
    const values = accountOccupied.get(connectionId) ?? [];
    values.push(slot.scheduled_for);
    accountOccupied.set(connectionId, values);
  }
  for (const post of postResult.data ?? []) {
    if (
      !post.connection_id ||
      !post.scheduled_for ||
      post.status === "CANCELLED"
    )
      continue;
    const values = accountOccupied.get(post.connection_id) ?? [];
    values.push(post.scheduled_for);
    accountOccupied.set(post.connection_id, values);
  }
  const timezones = new Map(
    (workspaces ?? []).map((workspace) => [
      workspace.id,
      workspace.default_timezone ?? "Europe/London",
    ]),
  );
  const results: CampaignSchedulerResult[] = [];
  for (const campaign of activeCampaigns) {
    try {
      results.push(
        await scheduleCampaign({
          campaign,
          channels: channels.filter(
            (channel) => channel.campaign_id === campaign.id,
          ),
          slots,
          accountOccupied,
          workspaceTimezone:
            timezones.get(campaign.workspace_id) ?? "Europe/London",
          now,
        }),
      );
    } catch (error) {
      console.error("Campaign scheduling failed", {
        campaignId: campaign.id,
        error,
      });
      results.push({
        campaignId: campaign.id,
        created: 0,
        skipped: 0,
        blocked: 0,
        reason: "Scheduling failed",
      });
    }
  }
  return results;
}

/** Rechecks and replenishes one active Campaign after a lifecycle change. */
export async function scheduleCampaignById(campaignId: string, now = new Date()) {
  const [result] = await scheduleActiveCampaigns(now, campaignId);
  return result ?? null;
}
