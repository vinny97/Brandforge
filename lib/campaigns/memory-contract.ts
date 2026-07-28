export const campaignMemoryTypes = [
  "REVIEW_APPROVAL",
  "REVIEW_REJECTION",
  "REVIEW_CANCELLATION",
  "PUBLISH_SUCCESS",
  "PUBLISH_FAILURE",
  "GENERATION_FAILURE",
] as const;

export type CampaignMemoryType = (typeof campaignMemoryTypes)[number];

export function campaignMemoryFingerprint(input: {
  memoryType: CampaignMemoryType;
  campaignChannelId: string | null;
}) {
  return `${input.memoryType.toLowerCase()}:${input.campaignChannelId ?? "campaign"}`;
}

export function reviewMemoryProjection(input: {
  outcome: "APPROVED" | "REJECTED" | "CANCELLED";
  campaignChannelId: string | null;
  socialPostId: string;
  executionSlotId: string;
  scheduledFor: string;
}) {
  const memoryType: CampaignMemoryType =
    input.outcome === "APPROVED"
      ? "REVIEW_APPROVAL"
      : input.outcome === "REJECTED"
        ? "REVIEW_REJECTION"
        : "REVIEW_CANCELLATION";
  return {
    memoryType,
    fingerprint: campaignMemoryFingerprint({
      memoryType,
      campaignChannelId: input.campaignChannelId,
    }),
    content:
      input.outcome === "APPROVED"
        ? "The latest Campaign content for this channel was approved."
        : input.outcome === "REJECTED"
          ? "The latest Campaign content for this channel was rejected in review."
          : "The latest Campaign content for this channel was cancelled.",
    value: {
      outcome: input.outcome,
      scheduledFor: input.scheduledFor,
    },
  };
}
