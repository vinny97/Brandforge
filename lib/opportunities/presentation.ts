import type { Opportunity, OpportunityContentFormat } from "./types";

export type OpportunityChannel =
  | "INSTAGRAM"
  | "FACEBOOK"
  | "LINKEDIN"
  | "TIKTOK"
  | "TWITTER";

const channelsForFormat: Partial<
  Record<OpportunityContentFormat, OpportunityChannel[]>
> = {
  INSTAGRAM_POST: ["INSTAGRAM"],
  CAROUSEL: ["INSTAGRAM"],
  STORY: ["INSTAGRAM", "FACEBOOK"],
  REEL: ["INSTAGRAM", "TIKTOK"],
  FACEBOOK: ["FACEBOOK"],
  LINKEDIN: ["LINKEDIN"],
  X: ["TWITTER"],
};

export function recommendedConnectedChannels(
  opportunity: Pick<Opportunity, "recommendedFormats">,
  activeProviders: Iterable<string>,
) {
  const active = new Set(activeProviders);
  return [
    ...new Set(
      opportunity.recommendedFormats.flatMap(
        (format) => channelsForFormat[format] ?? [],
      ),
    ),
  ].filter((provider) => active.has(provider));
}

/** Prioritise a post before a dated event, otherwise the workspace cadence. */
export function suggestedOpportunityPostingTime(input: {
  opportunity: Opportunity;
  defaultPostTime: string;
  timezone: string;
  now?: Date;
}) {
  const now = input.now ?? new Date();
  const startsAt = input.opportunity.metadata.startsAt
    ? new Date(input.opportunity.metadata.startsAt)
    : null;
  if (startsAt && startsAt.getTime() > now.getTime()) {
    const beforeEvent = new Date(startsAt.getTime() - 3 * 60 * 60 * 1000);
    return beforeEvent.getTime() > now.getTime() ? beforeEvent : now;
  }
  const [hours, minutes] = input.defaultPostTime.split(":").map(Number);
  const scheduled = new Date(now);
  scheduled.setHours(hours || 9, minutes || 0, 0, 0);
  if (scheduled.getTime() <= now.getTime()) scheduled.setDate(scheduled.getDate() + 1);
  return scheduled;
}

export function formatSupport(opportunity: Opportunity) {
  const supports = opportunity.supports.length
    ? opportunity.supports
    : opportunity.metadata.supports ?? [];
  return supports.map((support) => support.label).filter(Boolean);
}
