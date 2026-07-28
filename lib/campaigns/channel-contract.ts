import { z } from "zod";
import {
  CAMPAIGN_FORMATS,
  PUBLISHING_MODES,
  SOCIAL_PROVIDERS,
} from "@/lib/social/capability-types";

export const campaignChannelStatuses = [
  "DRAFT",
  "READY",
  "ACTIVE",
  "PAUSED",
  "BLOCKED",
  "COMPLETED",
  "FAILED",
] as const;

export const campaignChannelCadenceSchema = z
  .object({
    postsPerWeek: z.number().int().min(1).max(7).optional(),
    daysOfWeek: z.array(z.number().int().min(0).max(6)).max(7).optional(),
    localTimes: z
      .array(z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/))
      .max(7)
      .optional(),
    minimumGapHours: z.number().int().min(1).max(168).optional(),
    maximumPostsPerWeek: z.number().int().min(1).max(7).optional(),
  })
  .strict();

export const campaignChannelInputSchema = z.object({
  provider: z.enum(SOCIAL_PROVIDERS),
  connectionId: z.string().uuid().nullable().optional(),
  requestedPublishingMode: z.enum(PUBLISHING_MODES),
  formats: z.array(z.enum(CAMPAIGN_FORMATS)).min(1).max(8),
  cadence: campaignChannelCadenceSchema,
  strategy: z.record(z.string(), z.unknown()).default({}),
  timezone: z.string().min(1).max(100).nullable().optional(),
});

export type CampaignChannelInput = z.infer<typeof campaignChannelInputSchema>;
