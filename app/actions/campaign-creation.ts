"use server";

import { z } from "zod";
import { brandContext } from "@/app/actions/brandforge-production";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { getWorkspaceCreditBalance } from "@/lib/billing/credits";
import { estimateCampaignCredits } from "@/lib/campaigns/credit-estimator";
import { planCampaignStrategy } from "@/lib/campaigns/strategy-planner";
import { getBrandForgePageContext } from "@/lib/brandforge/page-context";
import {
  PUBLISHING_MODES,
  SOCIAL_PROVIDERS,
  type SocialConnectionStatus,
} from "@/lib/social/capabilities";

const campaignCreationSchema = z.object({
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

function formInput(formData: FormData) {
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
    goal: formData.get("goal"),
    offer: formData.get("offer") ?? "",
    audience: formData.get("audience") ?? "",
    channels,
    postsPerWeek: formData.get("postsPerWeek") ?? "2",
    monthlyCreditCap: monthlyCreditCap || null,
    modes,
  });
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
    const input = formInput(formData);
    const context = await getBrandForgePageContext();
    await requireWorkspaceAccess(context.user.id, context.workspaceId, [
      "OWNER",
      "ADMIN",
      "EDITOR",
    ]);
    if (!context.brand)
      return { error: "Choose a brand before planning a campaign." };

    const [{ data: connections, error: connectionError }, credits] =
      await Promise.all([
        context.database
          .from("social_connections")
          .select("id,provider,status")
          .eq("workspace_id", context.workspaceId)
          .in("provider", input.channels),
        getWorkspaceCreditBalance(context.workspaceId),
      ]);
    if (connectionError) throw connectionError;

    const connectionFor = (provider: (typeof input.channels)[number]) => {
      const connection = (connections ?? []).find(
        (candidate) => candidate.provider === provider,
      );
      const rawStatus = String(connection?.status ?? "MISSING").toUpperCase();
      const status = supportedConnectionStatuses.has(
        rawStatus as SocialConnectionStatus,
      )
        ? (rawStatus as SocialConnectionStatus)
        : "UNKNOWN";
      return {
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
