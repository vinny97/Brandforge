export const campaignStatuses = [
  "DRAFT",
  "PLANNING",
  "GENERATING",
  "REVIEW",
  "APPROVED",
  "ACTIVE",
  "COMPLETED",
  "PAUSED",
  "FAILED",
  "ARCHIVED",
] as const;
export type CampaignStatus = (typeof campaignStatuses)[number];

export const campaignItemStatuses = [
  "PLANNED",
  "GENERATING",
  "READY",
  "FAILED",
  "REJECTED",
] as const;
export type CampaignItemStatus = (typeof campaignItemStatuses)[number];

const campaignTransitions: Record<CampaignStatus, readonly CampaignStatus[]> = {
  DRAFT: ["PLANNING", "ARCHIVED"],
  PLANNING: ["REVIEW", "FAILED", "DRAFT"],
  GENERATING: ["REVIEW", "FAILED"],
  REVIEW: ["APPROVED", "DRAFT", "ARCHIVED", "FAILED"],
  APPROVED: ["ACTIVE", "PAUSED", "ARCHIVED"],
  ACTIVE: ["PAUSED", "COMPLETED", "FAILED", "ARCHIVED"],
  PAUSED: ["ACTIVE", "COMPLETED", "ARCHIVED"],
  COMPLETED: ["ARCHIVED", "DRAFT"],
  FAILED: ["DRAFT", "PLANNING", "ARCHIVED"],
  ARCHIVED: [],
};

const campaignItemTransitions: Record<
  CampaignItemStatus,
  readonly CampaignItemStatus[]
> = {
  PLANNED: ["GENERATING", "REJECTED"],
  GENERATING: ["READY", "FAILED"],
  READY: ["GENERATING", "REJECTED"],
  FAILED: ["GENERATING", "REJECTED"],
  REJECTED: ["PLANNED"],
};

export class CampaignTransitionError extends Error {
  constructor(entity: "campaign" | "campaign item", from: string, to: string) {
    super(`Cannot move ${entity} from ${from} to ${to}.`);
    this.name = "CampaignTransitionError";
  }
}

function transition<T extends string>(
  entity: "campaign" | "campaign item",
  map: Record<T, readonly T[]>,
  from: T,
  to: T,
) {
  if (!map[from].includes(to))
    throw new CampaignTransitionError(entity, from, to);
  return to;
}

export function transitionCampaign(from: CampaignStatus, to: CampaignStatus) {
  return transition("campaign", campaignTransitions, from, to);
}

export function transitionCampaignItem(
  from: CampaignItemStatus,
  to: CampaignItemStatus,
) {
  return transition("campaign item", campaignItemTransitions, from, to);
}
