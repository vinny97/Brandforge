import { z } from "zod";
import {
  CAMPAIGN_FORMATS,
  PUBLISHING_MODES,
} from "@/lib/social/capability-types";

export const executionSlotStatuses = [
  "PROPOSED",
  "MATERIALIZED",
  "QUEUED",
  "GENERATING",
  "NEEDS_APPROVAL",
  "SCHEDULED",
  "PUBLISHED",
  "SKIPPED",
  "CANCELLED",
  "BLOCKED",
  "FAILED",
] as const;

export const executionSlotInputSchema = z.object({
  campaignChannelId: z.string().uuid(),
  scheduledFor: z.coerce.date(),
  localScheduleKey: z.string().min(1).max(300),
  slotRevision: z.number().int().positive(),
  format: z.enum(CAMPAIGN_FORMATS),
  effectivePublishingMode: z.enum(PUBLISHING_MODES),
});

export function campaignExecutionSlotKey(input: {
  campaignChannelId: string;
  localScheduleKey: string;
  slotRevision: number;
}) {
  return `campaign-slot:${input.campaignChannelId}:${input.localScheduleKey}:r${input.slotRevision}`;
}
