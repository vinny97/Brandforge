import { creditCost, type CreditAction } from "@/lib/billing/credit-costs";
import { formatDateKey, zonedDateTimeToUtc } from "@/lib/content/scheduling";
import type {
  CampaignFormat,
  PublishingMode,
  SocialProvider,
} from "@/lib/social/capabilities";

export type CampaignPreviewItem = {
  id?: string;
  sequenceNumber: number;
  scheduledFor: string;
  provider: SocialProvider;
  format: CampaignFormat;
  topic: string;
  hook: string;
  copy: string;
  reason: string;
  requestedMode: PublishingMode;
  effectiveMode: PublishingMode;
  approvalState: "DRAFT" | "NEEDS_APPROVAL" | "READY";
  estimatedCredits: number;
  generationCreditAction: CreditAction | null;
};

type PreviewChannel = {
  provider: SocialProvider;
  strategy: string;
  format: CampaignFormat;
  requestedMode: PublishingMode;
  effectiveMode: PublishingMode;
  generationCreditAction: CreditAction | null;
};

const angles = [
  "The problem worth solving",
  "A point of view",
  "What changes for the customer",
  "How it works",
  "A practical proof point",
  "The objection to answer",
  "A clear next step",
] as const;

function localDateAfter(dateKey: string, days: number) {
  const [year, month, day] = dateKey.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function approvalState(
  mode: PublishingMode,
): CampaignPreviewItem["approvalState"] {
  if (mode === "APPROVAL") return "NEEDS_APPROVAL";
  if (mode === "AUTOPILOT") return "READY";
  return "DRAFT";
}

/**
 * Produces low-cost planning metadata for the next seven local days. It has no
 * side effects and deliberately never renders an image, carousel, or video.
 */
export function buildSevenDayCampaignPreview(input: {
  summary: string;
  keyMessage: string;
  goal: string;
  timezone: string;
  channels: PreviewChannel[];
  now?: Date;
}) {
  const now = input.now ?? new Date();
  const today = formatDateKey(now, input.timezone);
  return Array.from({ length: 7 }, (_, index): CampaignPreviewItem => {
    const channel = input.channels[index % input.channels.length];
    const angle = angles[index];
    const localDate = localDateAfter(today, index + 1);
    const hour = index % 2 === 0 ? "10" : "13";
    const scheduledFor = zonedDateTimeToUtc(
      `${localDate}T${hour}:00`,
      input.timezone,
    ).toISOString();
    const action = channel.generationCreditAction;
    return {
      sequenceNumber: index + 1,
      scheduledFor,
      provider: channel.provider,
      format: channel.format,
      topic: `${angle}: ${input.goal}`,
      hook: `${angle} for ${channel.provider === "TWITTER" ? "X" : channel.provider}`,
      copy: `${input.keyMessage} ${channel.strategy}`.trim(),
      reason: `Use ${angle.toLowerCase()} to move the campaign toward ${input.goal.toLowerCase()}.`,
      requestedMode: channel.requestedMode,
      effectiveMode: channel.effectiveMode,
      approvalState: approvalState(channel.effectiveMode),
      estimatedCredits: action ? creditCost(action) : 0,
      generationCreditAction: action,
    };
  });
}
