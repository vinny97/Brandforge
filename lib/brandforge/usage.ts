import { BrandForgeError } from "./errors";

export const defaultUsageLimits = {
  image_generation: 10,
  image_edit: 5,
  reel_render: 3,
  campaign_generation: 2,
  copy_regeneration: 20,
  uploaded_assets: 100,
} as const;
export type UsageEventType = keyof typeof defaultUsageLimits;

export function assertUsageWithinLimit(input: {
  eventType: UsageEventType;
  used: number;
  override?: number;
  featureEnabled?: boolean;
}) {
  if (input.featureEnabled === false)
    throw new BrandForgeError(
      "usage_limit",
      `${input.eventType} is disabled.`,
      false,
      "That feature is not enabled for this workspace.",
    );
  const limit = input.override ?? defaultUsageLimits[input.eventType];
  if (input.used >= limit)
    throw new BrandForgeError(
      "usage_limit",
      `${input.eventType} daily limit reached (${input.used}/${limit}).`,
      false,
      "This workspace has reached today’s temporary generation limit.",
    );
  return { remaining: Math.max(0, limit - input.used), limit };
}
