"use server";

import { z } from "zod";
import { brandContext } from "@/app/actions/brandforge-production";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { getWorkspaceCreditBalance } from "@/lib/billing/credits";
import { estimateCampaignCredits } from "@/lib/campaigns/credit-estimator";
import {
  buildSevenDayCampaignPreview,
  type CampaignPreviewItem,
} from "@/lib/campaigns/seven-day-preview";
import { planCampaignStrategy } from "@/lib/campaigns/strategy-planner";
import { formatDateKey } from "@/lib/content/scheduling";
import { getBrandForgePageContext } from "@/lib/brandforge/page-context";
import { isBusinessIntelligenceAvailableForWorkspace } from "@/lib/opportunities/rollout";
import {
  PUBLISHING_MODES,
  SOCIAL_PROVIDERS,
  type SocialConnectionStatus,
} from "@/lib/social/capabilities";

const campaignCreationSchema = z.object({
  opportunityId: z.string().uuid().optional(),
  goal: z.string().trim().min(2, "Describe what you want to achieve.").max(500),
  offer: z.string().trim().max(1_000),
  audience: z.string().trim().max(1_000),
  channels: z
    .array(z.enum(SOCIAL_PROVIDERS))
    .min(1, "Choose at least one channel."),
  postsPerWeek: z.coerce.number().int().min(1).max(7),
  monthlyCreditCap: z.coerce.number().int().min(0).nullable(),
  modes: z.record(z.enum(SOCIAL_PROVIDERS), z.enum(PUBLISHING_MODES)),
});
type CampaignCreationInput = z.infer<typeof campaignCreationSchema>;

export type CampaignRecommendationState =
  | { error?: string; result?: never }
  | {
      error?: never;
      result: {
        summary: string;
        keyMessage: string;
        audienceStrategy: string;
        channels: Array<{
          provider: string;
          strategy: string;
          format: string;
          requestedMode: string;
          effectiveMode: string;
          warning: string | null;
          capabilityState: string;
        }>;
        estimate: {
          weeklyCredits: number;
          monthlyCredits: number;
          currentBalance: number;
          remainingAfterEstimate: number;
          monthlyCreditCap: number | null;
          fitsBalance: boolean;
          fitsCampaignCap: boolean;
          unpricedChannels: string[];
        };
      };
    };

const supportedConnectionStatuses = new Set<SocialConnectionStatus>([
  "MISSING",
  "PENDING",
  "ACTIVE",
  "FAILED",
  "EXPIRED",
  "DISABLED",
  "UNKNOWN",
]);

function formInput(formData: FormData): CampaignCreationInput {
  const channels = formData.getAll("channel").map(String);
  const modes = Object.fromEntries(
    channels.map((provider) => [
      provider,
      String(formData.get(`mode_${provider}`) ?? "DRAFT"),
    ]),
  );
  const monthlyCreditCap = String(
    formData.get("monthlyCreditCap") ?? "",
  ).trim();
  return campaignCreationSchema.parse({
    opportunityId: String(formData.get("opportunityId") ?? "").trim() || undefined,
    goal: formData.get("goal"),
    offer: formData.get("offer") ?? "",
    audience: formData.get("audience") ?? "",
    channels,
    postsPerWeek: formData.get("postsPerWeek") ?? "2",
    monthlyCreditCap: monthlyCreditCap || null,
    modes,
  });
}

async function prepareCampaignRecommendation(formData: FormData) {
  let input = formInput(formData);
  const context = await getBrandForgePageContext();
  await requireWorkspaceAccess(context.user.id, context.workspaceId, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);
  if (!context.brand)
    throw new Error("Choose a brand before planning a campaign.");

  if (input.opportunityId) {
    const available = await isBusinessIntelligenceAvailableForWorkspace(
      context.database,
      context.workspaceId,
    );
    if (!available) throw new Error("This recommendation is not available.");
    const { data: opportunity, error } = await context.database
      .from("opportunities")
      .select("id,title,summary,metadata")
      .eq("id", input.opportunityId)
      .eq("brand_id", context.brand.id)
      .in("status", ["NEW", "VIEWED"])
      .gt("expires_at", new Date().toISOString())
      .maybeSingle();
    if (error) throw error;
    if (!opportunity) throw new Error("This recommendation is no longer available.");
    const metadata = (opportunity.metadata ?? {}) as {
      audience?: string | null;
      reasons?: Array<{ label?: string }>;
      supports?: Array<{ label?: string }>;
    };
    const offer = [
      opportunity.summary,
      metadata.supports?.length
        ? `Verified support: ${metadata.supports.map((support) => support.label).filter(Boolean).join("; ")}`
        : "",
      metadata.reasons?.length
        ? `Why now: ${metadata.reasons.map((reason) => reason.label).filter(Boolean).join("; ")}`
        : "",
    ]
      .filter(Boolean)
      .join("\n");
    input = {
      ...input,
      goal: opportunity.title,
      offer,
      audience: metadata.audience ?? input.audience,
    };
  }

  const [connectionResult, credits, workspaceResult] = await Promise.all([
    context.database
      .from("social_connections")
      .select("id,provider,status")
      .eq("workspace_id", context.workspaceId)
      .in("provider", input.channels),
    getWorkspaceCreditBalance(context.workspaceId),
    context.database
      .from("workspaces")
      .select("default_timezone")
      .eq("id", context.workspaceId)
      .maybeSingle(),
  ]);
  if (connectionResult.error) throw connectionResult.error;
  if (workspaceResult.error) throw workspaceResult.error;
  const connections = connectionResult.data ?? [];
  const connectionFor = (provider: (typeof input.channels)[number]) => {
    const connection = connections.find(
      (candidate) => candidate.provider === provider,
    );
    const rawStatus = String(connection?.status ?? "MISSING").toUpperCase();
    const status = supportedConnectionStatuses.has(
      rawStatus as SocialConnectionStatus,
    )
      ? (rawStatus as SocialConnectionStatus)
      : "UNKNOWN";
    return {
      id: connection?.id ?? null,
      status,
      // This only reflects a verified Campaign publisher, not a generic OAuth connection.
      publisherAvailable: provider === "INSTAGRAM" && status === "ACTIVE",
    };
  };

  const plan = await planCampaignStrategy({
    goal: input.goal,
    offer: input.offer || undefined,
    audience: input.audience || undefined,
    brandContext: await brandContext(context.database, context.brand.id),
    channels: input.channels.map((provider) => ({
      provider,
      requestedMode: input.modes[provider],
      connection: connectionFor(provider),
    })),
  });
  const currentBalance =
    credits.monthly_credits_remaining + credits.purchased_credits_remaining;
  const estimate = estimateCampaignCredits({
    currentBalance,
    monthlyCreditCap: input.monthlyCreditCap,
    channels: plan.channels.map((channel) => ({
      provider: channel.provider,
      format: channel.format,
      postsPerWeek: input.postsPerWeek,
    })),
  });
  return {
    input,
    context,
    connections,
    connectionFor,
    plan,
    estimate,
    timezone: workspaceResult.data?.default_timezone ?? "Europe/London",
  };
}

/**
 * Builds planning-only recommendations. It never creates a campaign, slot,
 * social post, or final media; C10 and C11 own those commitments.
 */
export async function recommendCampaignStrategy(
  _: CampaignRecommendationState,
  formData: FormData,
): Promise<CampaignRecommendationState> {
  try {
    const { plan, estimate } = await prepareCampaignRecommendation(formData);

    return {
      result: {
        summary: plan.summary,
        keyMessage: plan.keyMessage,
        audienceStrategy: plan.audienceStrategy,
        channels: plan.channels.map((channel) => ({
          provider: channel.provider,
          strategy: channel.strategy,
          format: channel.format,
          requestedMode: channel.requestedMode,
          effectiveMode: channel.effectiveMode,
          warning:
            channel.capability.state === "ALLOWED"
              ? null
              : channel.capability.message,
          capabilityState: channel.capability.state,
        })),
        estimate: {
          weeklyCredits: estimate.weeklyCredits,
          monthlyCredits: estimate.monthlyCredits,
          currentBalance: estimate.currentBalance,
          remainingAfterEstimate: estimate.remainingAfterEstimate,
          monthlyCreditCap: estimate.monthlyCreditCap,
          fitsBalance: estimate.fitsBalance,
          fitsCampaignCap: estimate.fitsCampaignCap,
          unpricedChannels: estimate.unpricedChannels.map(
            (channel) => channel.provider,
          ),
        },
      },
    };
  } catch (error) {
    if (error instanceof z.ZodError)
      return {
        error: error.issues[0]?.message ?? "Check the campaign details.",
      };
    console.error("Campaign recommendation failed", error);
    return {
      error: "We could not prepare the campaign strategy. Please try again.",
    };
  }
}

export type CampaignPreviewState =
  | { error?: string; preview?: never }
  | {
      error?: never;
      preview: {
        campaignId: string;
        timezone: string;
        items: CampaignPreviewItem[];
      };
    };

const previewMetadataSchema = z.object({
  sequenceNumber: z.number().int().positive(),
  scheduledFor: z.string().datetime(),
  provider: z.enum(SOCIAL_PROVIDERS),
  format: z.string(),
  topic: z.string().min(1).max(500),
  hook: z.string().min(1).max(500),
  copy: z.string().min(1).max(4_000),
  reason: z.string().min(1).max(1_000),
  requestedMode: z.enum(PUBLISHING_MODES),
  effectiveMode: z.enum(PUBLISHING_MODES),
  approvalState: z.enum(["DRAFT", "NEEDS_APPROVAL", "READY"]),
  estimatedCredits: z.number().int().min(0),
  generationCreditAction: z.string().nullable(),
  revision: z.number().int().nonnegative().default(0),
});

function previewMetadata(item: CampaignPreviewItem, revision = 0) {
  return { ...item, revision };
}

/**
 * Persists a seven-day planning preview only. Campaign activation, execution
 * slots, final media generation, and publishing remain C11+ responsibilities.
 */
export async function createSevenDayCampaignPreview(
  formData: FormData,
): Promise<CampaignPreviewState> {
  try {
    const prepared = await prepareCampaignRecommendation(formData);
    const { context, input, plan, estimate, timezone } = prepared;
    if (!context.brand)
      return { error: "Choose a brand before planning a campaign." };
    const preview = buildSevenDayCampaignPreview({
      summary: plan.summary,
      keyMessage: plan.keyMessage,
      goal: input.goal,
      timezone,
      channels: plan.channels.map((channel) => ({
        provider: channel.provider,
        strategy: channel.strategy,
        format: channel.format,
        requestedMode: channel.requestedMode,
        effectiveMode: channel.effectiveMode,
        generationCreditAction:
          channel.capability.capability.generationCreditAction ?? null,
      })),
    });
    const { data: campaign, error: campaignError } = await context.database
      .from("campaigns")
      .insert({
        workspace_id: context.workspaceId,
        brand_id: context.brand.id,
        name: input.goal.slice(0, 160),
        objective: input.goal,
        description: input.audience || null,
        offer: input.offer || null,
        start_date: formatDateKey(new Date(preview[0].scheduledFor), timezone),
        end_date: formatDateKey(
          new Date(preview[preview.length - 1].scheduledFor),
          timezone,
        ),
        platforms: input.channels,
        strategy: {
          version: 1,
          summary: plan.summary,
          keyMessage: plan.keyMessage,
          audienceStrategy: plan.audienceStrategy,
          timezone,
          contentGenerationMode: plan.contentGenerationMode ?? "CAMPAIGN",
          campaignGoalKind: plan.campaignGoalKind ?? null,
          sequence: plan.sequence ?? [],
          visualKit: plan.visualKit ?? null,
        },
        monthly_credit_cap: input.monthlyCreditCap,
        credit_estimate: estimate,
        status: "DRAFT",
        source_opportunity_id: input.opportunityId ?? null,
        created_by_user_id: context.user.id,
      })
      .select("id")
      .single();
    if (campaignError) throw campaignError;

    const { data: campaignChannels, error: channelError } =
      await context.database
        .from("campaign_channels")
        .insert(
          plan.channels.map((channel) => ({
            workspace_id: context.workspaceId,
            brand_id: context.brand.id,
            campaign_id: campaign.id,
            provider: channel.provider,
            connection_id: prepared.connectionFor(channel.provider).id,
            status:
              channel.capability.state === "BLOCKED" ? "BLOCKED" : "DRAFT",
            requested_publishing_mode: channel.requestedMode,
            effective_publishing_mode: channel.effectiveMode,
            capability_reason:
              channel.capability.state === "ALLOWED"
                ? null
                : channel.capability.message,
            formats: [channel.format],
            cadence: { postsPerWeek: input.postsPerWeek },
            strategy: { summary: channel.strategy },
            timezone,
          })),
        )
        .select("id,provider");
    if (channelError) throw channelError;
    const channelIds = new Map(
      (campaignChannels ?? []).map((channel) => [channel.provider, channel.id]),
    );
    const { data: savedItems, error: itemError } = await context.database
      .from("campaign_items")
      .insert(
        preview.map((item) => ({
          campaign_id: campaign.id,
          campaign_channel_id: channelIds.get(item.provider),
          sequence_number: item.sequenceNumber,
          planned_date: formatDateKey(new Date(item.scheduledFor), timezone),
          preview_scheduled_for: item.scheduledFor,
          platform: item.provider,
          creative_type: item.format,
          objective: item.topic,
          brief: item.copy,
          status: "PLANNED",
          preview_metadata: previewMetadata(item),
        })),
      )
      .select("id,sequence_number");
    if (itemError) throw itemError;
    const ids = new Map(
      (savedItems ?? []).map((item) => [item.sequence_number, item.id]),
    );
    if (input.opportunityId) {
      const { error: opportunityError } = await context.database
        .from("opportunities")
        .update({ status: "GENERATED" })
        .eq("id", input.opportunityId)
        .eq("brand_id", context.brand.id)
        .in("status", ["NEW", "VIEWED"]);
      if (opportunityError) throw opportunityError;
      const { error: eventError } = await context.database
        .from("usage_events")
        .insert({
          workspace_id: context.workspaceId,
          user_id: context.user.id,
          event_type: "OPPORTUNITY_GENERATED",
          quantity: 1,
          metadata: {
            brand_id: context.brand.id,
            opportunity_id: input.opportunityId,
            campaign_id: campaign.id,
            source: "CAMPAIGN",
          },
        });
      if (eventError) throw eventError;
    }
    return {
      preview: {
        campaignId: campaign.id,
        timezone,
        items: preview.map((item) => ({
          ...item,
          id: ids.get(item.sequenceNumber),
        })),
      },
    };
  } catch (error) {
    if (error instanceof z.ZodError)
      return {
        error: error.issues[0]?.message ?? "Check the campaign details.",
      };
    console.error("Campaign preview failed", error);
    return {
      error: "We could not build the seven-day preview. Please try again.",
    };
  }
}

async function editablePreviewItem(input: {
  campaignId: string;
  itemId: string;
}) {
  const context = await getBrandForgePageContext();
  const { data: item, error } = await context.database
    .from("campaign_items")
    .select(
      "id,campaign_id,preview_metadata,campaigns!inner(workspace_id,brand_id)",
    )
    .eq("id", input.itemId)
    .eq("campaign_id", input.campaignId)
    .maybeSingle();
  if (error) throw error;
  const campaign = item?.campaigns as unknown as {
    workspace_id: string;
    brand_id: string;
  } | null;
  if (!item || !campaign || campaign.brand_id !== context.brand?.id)
    throw new Error("Campaign preview item was not found.");
  await requireWorkspaceAccess(context.user.id, campaign.workspace_id, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);
  return {
    context,
    item,
    metadata: previewMetadataSchema.parse(item.preview_metadata),
  };
}

const previewItemEditSchema = z.object({
  campaignId: z.string().uuid(),
  itemId: z.string().uuid(),
  topic: z.string().trim().min(1).max(500),
  hook: z.string().trim().min(1).max(500),
  copy: z.string().trim().min(1).max(4_000),
  reason: z.string().trim().min(1).max(1_000),
});

export async function updateCampaignPreviewItem(
  rawInput: z.input<typeof previewItemEditSchema>,
) {
  try {
    const input = previewItemEditSchema.parse(rawInput);
    const { context, item, metadata } = await editablePreviewItem(input);
    const next = {
      ...metadata,
      topic: input.topic,
      hook: input.hook,
      copy: input.copy,
      reason: input.reason,
    };
    const { error } = await context.database
      .from("campaign_items")
      .update({
        objective: next.topic,
        brief: next.copy,
        preview_metadata: next,
      })
      .eq("id", item.id);
    if (error) throw error;
    return { item: { ...next, id: item.id } as CampaignPreviewItem };
  } catch (error) {
    console.error("Campaign preview edit failed", error);
    return { error: "We could not save that preview item." };
  }
}

export async function removeCampaignPreviewItem(input: {
  campaignId: string;
  itemId: string;
}) {
  try {
    const parsed = z
      .object({ campaignId: z.string().uuid(), itemId: z.string().uuid() })
      .parse(input);
    const { context, item, metadata } = await editablePreviewItem(parsed);
    const { error } = await context.database
      .from("campaign_items")
      .update({
        status: "REJECTED",
        preview_metadata: { ...metadata, removed: true },
      })
      .eq("id", item.id);
    if (error) throw error;
    return { itemId: item.id };
  } catch (error) {
    console.error("Campaign preview removal failed", error);
    return { error: "We could not remove that preview item." };
  }
}

export async function regenerateCampaignPreviewItem(input: {
  campaignId: string;
  itemId: string;
}) {
  try {
    const parsed = z
      .object({ campaignId: z.string().uuid(), itemId: z.string().uuid() })
      .parse(input);
    const { context, item, metadata } = await editablePreviewItem(parsed);
    const revision = metadata.revision + 1;
    const next = {
      ...metadata,
      hook: `A fresh angle: ${metadata.topic}`,
      copy: `${metadata.copy} This refreshed planning version leads with a clearer customer outcome.`,
      revision,
    };
    const { error } = await context.database
      .from("campaign_items")
      .update({ brief: next.copy, preview_metadata: next })
      .eq("id", item.id);
    if (error) throw error;
    return { item: { ...next, id: item.id } as CampaignPreviewItem };
  } catch (error) {
    console.error("Campaign preview refresh failed", error);
    return { error: "We could not refresh that preview item." };
  }
}
