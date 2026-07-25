export const PLAN_KEYS = ["FREE", "STARTER", "GROWTH"] as const;
export type PlanKey = (typeof PLAN_KEYS)[number];

export type PlanEntitlements = {
  monthlyCredits: number;
  maxBrands: number;
  maxUsers: number;
  maxSocialAccounts: number;
  watermark: boolean;
  schedulingEnabled: boolean;
  recurringCampaigns: boolean;
  approvalsEnabled: boolean;
  analyticsEnabled: boolean;
  videoEnabled: boolean;
  priorityGeneration: boolean;
};

export const PLAN_CONFIG: Record<
  PlanKey,
  PlanEntitlements & {
    name: string;
    monthlyPricePence: number;
    priceDisplay: string;
    description: string;
  }
> = {
  FREE: {
    name: "Free",
    monthlyPricePence: 0,
    priceDisplay: "£0",
    description: "Try BrandForge and create your first pieces of content.",
    monthlyCredits: 10,
    maxBrands: 1,
    maxUsers: 1,
    maxSocialAccounts: 1,
    watermark: true,
    schedulingEnabled: true,
    recurringCampaigns: false,
    approvalsEnabled: false,
    analyticsEnabled: false,
    videoEnabled: false,
    priorityGeneration: false,
  },
  STARTER: {
    name: "Starter",
    monthlyPricePence: 1_199,
    priceDisplay: "£11.99 per month",
    description: "Consistent social content for one independent business.",
    monthlyCredits: 100,
    maxBrands: 1,
    maxUsers: 1,
    maxSocialAccounts: 5,
    watermark: false,
    schedulingEnabled: true,
    recurringCampaigns: false,
    approvalsEnabled: false,
    analyticsEnabled: false,
    videoEnabled: false,
    priorityGeneration: false,
  },
  GROWTH: {
    name: "Growth",
    monthlyPricePence: 2_499,
    priceDisplay: "£24.99 per month",
    description: "More brands, automation, video, approvals and analytics.",
    monthlyCredits: 300,
    maxBrands: 3,
    maxUsers: 3,
    maxSocialAccounts: 15,
    watermark: false,
    schedulingEnabled: true,
    recurringCampaigns: true,
    approvalsEnabled: true,
    analyticsEnabled: true,
    videoEnabled: true,
    priorityGeneration: true,
  },
};

export function isPlanKey(value: unknown): value is PlanKey {
  return typeof value === "string" && PLAN_KEYS.includes(value as PlanKey);
}

export function paidPlan(value: unknown): value is Exclude<PlanKey, "FREE"> {
  return value === "STARTER" || value === "GROWTH";
}

export function entitlementsForPlan(plan: PlanKey) {
  return PLAN_CONFIG[plan];
}

export function canCreateBrand(plan: PlanKey, currentCount: number) {
  return currentCount < PLAN_CONFIG[plan].maxBrands;
}

export function canInviteMember(plan: PlanKey, currentCount: number) {
  return currentCount < PLAN_CONFIG[plan].maxUsers;
}

export function canConnectSocialAccount(plan: PlanKey, currentCount: number) {
  return currentCount < PLAN_CONFIG[plan].maxSocialAccounts;
}

export function canUseVideoGeneration(plan: PlanKey) {
  return PLAN_CONFIG[plan].videoEnabled;
}

export function canCreateRecurringCampaign(plan: PlanKey) {
  return PLAN_CONFIG[plan].recurringCampaigns;
}

export function canUseApprovals(plan: PlanKey) {
  return PLAN_CONFIG[plan].approvalsEnabled;
}
