import "server-only";
import { z } from "zod";
import { getCreativeIntelligenceProvider } from "@/lib/brandforge/provider-registry";
import type { CreativeIntelligenceProvider } from "@/lib/brandforge/providers";
import {
  buildCampaignSequence,
  buildCampaignVisualKit,
  detectCampaignGoalKind,
} from "@/lib/content-generation";
import { isCampaignSequenceStrategyEnabled } from "@/lib/config/features";
import {
  resolvePublishingCapability,
  type CampaignFormat,
  type ConnectionCapabilityInput,
  type PublishingMode,
  type SocialProvider,
} from "@/lib/social/capabilities";

const channelRequestSchema = z.object({
  provider: z.enum([
    "INSTAGRAM",
    "FACEBOOK",
    "LINKEDIN",
    "TWITTER",
    "TIKTOK",
    "YOUTUBE",
  ]),
  requestedMode: z.enum(["DRAFT", "APPROVAL", "AUTOPILOT"]),
  connection: z.object({
    status: z.enum([
      "MISSING",
      "PENDING",
      "ACTIVE",
      "FAILED",
      "EXPIRED",
      "DISABLED",
      "UNKNOWN",
    ]),
    publisherAvailable: z.boolean(),
  }),
});

export const campaignStrategyRequestSchema = z.object({
  goal: z.string().min(2).max(500),
  offer: z.string().max(1_000).optional(),
  audience: z.string().max(1_000).optional(),
  brandContext: z.string().min(1),
  channels: z.array(channelRequestSchema).min(1).max(6),
});

const platformFor: Record<
  SocialProvider,
  "instagram" | "facebook" | "linkedin" | "tiktok"
> = {
  INSTAGRAM: "instagram",
  FACEBOOK: "facebook",
  LINKEDIN: "linkedin",
  TIKTOK: "tiktok",
  TWITTER: "linkedin",
  YOUTUBE: "tiktok",
};

function formatFor(creativeType: string): CampaignFormat {
  if (creativeType === "text_post") return "TEXT";
  if (creativeType === "carousel") return "CAROUSEL";
  if (creativeType === "short_reel" || creativeType === "animated_story")
    return "LIGHTWEIGHT_MOTION_VIDEO";
  return "IMAGE";
}

export async function planCampaignStrategy(
  rawInput: z.input<typeof campaignStrategyRequestSchema>,
  intelligence: CreativeIntelligenceProvider = getCreativeIntelligenceProvider(),
) {
  const input = campaignStrategyRequestSchema.parse(rawInput);
  const providerResult = await intelligence.generateCampaignStrategy({
    brandContext: input.brandContext,
    brief: [input.goal, input.offer, input.audience].filter(Boolean).join("\n"),
    platforms: input.channels.map((channel) => platformFor[channel.provider]),
    size: Math.max(input.channels.length, 3),
  });

  const channels = input.channels.map((channel) => {
    const item = providerResult.data.items.find(
      (candidate) => candidate.platform === platformFor[channel.provider],
    );
    const format = formatFor(item?.creativeType ?? "image_post");
    const capability = resolvePublishingCapability({
      provider: channel.provider,
      format,
      requestedMode: channel.requestedMode as PublishingMode,
      connection: channel.connection as ConnectionCapabilityInput,
    });
    return {
      provider: channel.provider,
      strategy: item?.brief ?? providerResult.data.concept,
      format,
      requestedMode: channel.requestedMode,
      effectiveMode: capability.effectiveMode,
      capability,
    };
  });

  const sequence = isCampaignSequenceStrategyEnabled()
    ? buildCampaignSequence({
        goal: input.goal,
        productOrService: input.offer,
      })
    : [];
  const visualKit = isCampaignSequenceStrategyEnabled()
    ? buildCampaignVisualKit({
        campaignId: "pending",
      })
    : null;

  return {
    summary: providerResult.data.concept,
    keyMessage: providerResult.data.keyMessage,
    contentGenerationMode: "CAMPAIGN" as const,
    campaignGoalKind: detectCampaignGoalKind(input.goal),
    sequence,
    visualKit,
    audienceStrategy: providerResult.data.audienceStrategy,
    channels,
    promptMetadata: {
      provider: providerResult.provider,
      model: providerResult.model,
      requestId: providerResult.requestId,
      promptHash: providerResult.promptHash,
      promptTemplateVersion: providerResult.promptTemplateVersion,
      outputSchemaVersion: providerResult.outputSchemaVersion,
    },
  };
}
