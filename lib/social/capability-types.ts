import type { CreditAction } from "@/lib/billing/credit-costs";

export const SOCIAL_PROVIDERS = [
  "INSTAGRAM",
  "FACEBOOK",
  "LINKEDIN",
  "TWITTER",
  "TIKTOK",
  "YOUTUBE",
] as const;
export type SocialProvider = (typeof SOCIAL_PROVIDERS)[number];

export const CAMPAIGN_FORMATS = [
  "TEXT",
  "IMAGE",
  "CAROUSEL",
  "NATIVE_PHOTO_SLIDESHOW",
  "LIGHTWEIGHT_MOTION_VIDEO",
  "UPLOADED_VIDEO",
  "GENERATED_AI_VIDEO",
  "THREAD",
] as const;
export type CampaignFormat = (typeof CAMPAIGN_FORMATS)[number];

export const CAMPAIGN_FORMAT_LABELS: Record<CampaignFormat, string> = {
  TEXT: "Text",
  IMAGE: "Image",
  CAROUSEL: "Instagram Carousel",
  NATIVE_PHOTO_SLIDESHOW: "TikTok Slideshow",
  LIGHTWEIGHT_MOTION_VIDEO: "Lightweight motion video",
  UPLOADED_VIDEO: "Uploaded video",
  GENERATED_AI_VIDEO: "Generated AI video",
  THREAD: "Thread",
};

export function campaignFormatLabel(format: CampaignFormat) {
  return CAMPAIGN_FORMAT_LABELS[format];
}

export const PUBLISHING_MODES = ["DRAFT", "APPROVAL", "AUTOPILOT"] as const;
export type PublishingMode = (typeof PUBLISHING_MODES)[number];

export type SocialConnectionStatus =
  | "MISSING"
  | "PENDING"
  | "ACTIVE"
  | "FAILED"
  | "EXPIRED"
  | "DISABLED"
  | "UNKNOWN";

export type CapabilityState =
  | "ALLOWED"
  | "DOWNGRADED"
  | "DRAFT_ONLY"
  | "BLOCKED";

export type CapabilityCode =
  | "FORMAT_UNSUPPORTED"
  | "ACTIVE_CONNECTION_REQUIRED"
  | "AUTOPILOT_PUBLISHER_UNAVAILABLE"
  | "FORMAT_REQUIRES_APPROVAL"
  | "APPROVAL_WORKFLOW_UNAVAILABLE"
  | "MODE_ALLOWED";

export interface ConnectionCapabilityInput {
  id?: string;
  status: SocialConnectionStatus;
  /** True only when a verified Campaign publisher adapter is available. */
  publisherAvailable: boolean;
}

export interface FormatCapability {
  format: CampaignFormat;
  canPlan: boolean;
  canGenerate: boolean;
  canSchedule: boolean;
  canPublish: boolean;
  requiresUserMedia: boolean;
  requiresApproval: boolean;
  allowsAutopilot: boolean;
  generationCreditAction?: CreditAction;
  fallbackFormat?: CampaignFormat;
}

export interface CapabilityResolution {
  provider: SocialProvider;
  format: CampaignFormat;
  requestedMode: PublishingMode;
  effectiveMode: PublishingMode;
  state: CapabilityState;
  code: CapabilityCode;
  message: string;
  capability: FormatCapability;
}
