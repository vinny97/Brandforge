import type {
  CampaignFormat,
  CapabilityResolution,
  ConnectionCapabilityInput,
  FormatCapability,
  PublishingMode,
  SocialProvider,
} from "@/lib/social/capability-types";

export * from "@/lib/social/capability-types";

const unsupportedCapability = (format: CampaignFormat): FormatCapability => ({
  format,
  canPlan: false,
  canGenerate: false,
  canSchedule: false,
  canPublish: false,
  requiresUserMedia: false,
  requiresApproval: false,
  allowsAutopilot: false,
});

const staticImageCapability: FormatCapability = {
  format: "IMAGE",
  canPlan: true,
  canGenerate: true,
  canSchedule: true,
  canPublish: true,
  requiresUserMedia: false,
  requiresApproval: false,
  allowsAutopilot: true,
  generationCreditAction: "SINGLE_IMAGE_POST",
};

const draftStaticImageCapability: FormatCapability = {
  ...staticImageCapability,
  canSchedule: false,
  canPublish: false,
  allowsAutopilot: false,
};

const draftPlanningCapability = (format: CampaignFormat): FormatCapability => ({
  format,
  canPlan: true,
  canGenerate: false,
  canSchedule: false,
  canPublish: false,
  requiresUserMedia: false,
  requiresApproval: false,
  allowsAutopilot: false,
});

const lightweightMotionCapability: FormatCapability = {
  format: "LIGHTWEIGHT_MOTION_VIDEO",
  canPlan: true,
  canGenerate: false,
  canSchedule: false,
  canPublish: false,
  requiresUserMedia: false,
  requiresApproval: true,
  allowsAutopilot: false,
};

const campaignCapabilityRegistry: Readonly<
  Partial<
    Record<SocialProvider, Partial<Record<CampaignFormat, FormatCapability>>>
  >
> = {
  INSTAGRAM: {
    IMAGE: staticImageCapability,
    LIGHTWEIGHT_MOTION_VIDEO: lightweightMotionCapability,
  },
  FACEBOOK: { IMAGE: staticImageCapability },
  LINKEDIN: {
    TEXT: draftPlanningCapability("TEXT"),
    IMAGE: draftPlanningCapability("IMAGE"),
  },
  TWITTER: {
    TEXT: draftPlanningCapability("TEXT"),
    IMAGE: draftPlanningCapability("IMAGE"),
    THREAD: draftPlanningCapability("THREAD"),
  },
  TIKTOK: {
    // Photo slideshows publish through Zernio as native TikTok photo carousels.
    NATIVE_PHOTO_SLIDESHOW: {
      format: "NATIVE_PHOTO_SLIDESHOW",
      canPlan: true,
      canGenerate: true,
      canSchedule: true,
      canPublish: true,
      requiresUserMedia: false,
      requiresApproval: true,
      allowsAutopilot: false,
      generationCreditAction: "CAROUSEL_GENERATION",
    },
    // Uploaded and rendered videos publish through Zernio (or Composio fallback).
    UPLOADED_VIDEO: {
      format: "UPLOADED_VIDEO",
      canPlan: true,
      canGenerate: false,
      canSchedule: true,
      canPublish: true,
      requiresUserMedia: true,
      requiresApproval: true,
      allowsAutopilot: false,
    },
    IMAGE: {
      format: "IMAGE",
      canPlan: true,
      canGenerate: true,
      canSchedule: true,
      canPublish: true,
      requiresUserMedia: false,
      requiresApproval: true,
      allowsAutopilot: false,
      generationCreditAction: "SINGLE_IMAGE_POST",
    },
  },
};

/**
 * Returns Campaign capabilities only. A provider-specific, user-initiated
 * publishing screen does not make that provider an automatic Campaign
 * publisher until the Campaign scheduler can use and verify the same path.
 */
export function getFormatCapability(
  provider: SocialProvider,
  format: CampaignFormat,
): FormatCapability {
  return (
    campaignCapabilityRegistry[provider]?.[format] ??
    unsupportedCapability(format)
  );
}

function resolution(
  input: {
    provider: SocialProvider;
    format: CampaignFormat;
    requestedMode: PublishingMode;
  },
  capability: FormatCapability,
  effectiveMode: PublishingMode,
  state: CapabilityResolution["state"],
  code: CapabilityResolution["code"],
  message: string,
): CapabilityResolution {
  return { ...input, effectiveMode, state, code, message, capability };
}

export function resolvePublishingCapability(input: {
  provider: SocialProvider;
  format: CampaignFormat;
  requestedMode: PublishingMode;
  connection: ConnectionCapabilityInput;
}): CapabilityResolution {
  const capability = getFormatCapability(input.provider, input.format);
  const base = {
    provider: input.provider,
    format: input.format,
    requestedMode: input.requestedMode,
  };

  if (!capability.canPlan) {
    return resolution(
      base,
      capability,
      "DRAFT",
      "BLOCKED",
      "FORMAT_UNSUPPORTED",
      "This format is not available for this platform in Campaigns yet.",
    );
  }

  if (input.requestedMode === "DRAFT") {
    return resolution(
      base,
      capability,
      "DRAFT",
      "ALLOWED",
      "MODE_ALLOWED",
      "This content can be prepared as a draft.",
    );
  }

  if (input.requestedMode === "APPROVAL") {
    if (!capability.canGenerate && !capability.canSchedule) {
      return resolution(
        base,
        capability,
        "DRAFT",
        "DRAFT_ONLY",
        "APPROVAL_WORKFLOW_UNAVAILABLE",
        "This format needs a manual draft workflow before it can enter approval.",
      );
    }
    return resolution(
      base,
      capability,
      "APPROVAL",
      "ALLOWED",
      "MODE_ALLOWED",
      "This content will require approval before any publishing step.",
    );
  }

  if (
    !capability.allowsAutopilot ||
    !capability.canSchedule ||
    !capability.canPublish
  ) {
    return resolution(
      base,
      capability,
      "DRAFT",
      "DRAFT_ONLY",
      "AUTOPILOT_PUBLISHER_UNAVAILABLE",
      "Automatic publishing is not available for this platform and format yet.",
    );
  }

  if (capability.requiresApproval) {
    return resolution(
      base,
      capability,
      "APPROVAL",
      "DOWNGRADED",
      "FORMAT_REQUIRES_APPROVAL",
      "This format must be approved before it can be published.",
    );
  }

  if (input.connection.status !== "ACTIVE") {
    return resolution(
      base,
      capability,
      "DRAFT",
      "DRAFT_ONLY",
      "ACTIVE_CONNECTION_REQUIRED",
      "Connect and verify this platform before enabling automatic publishing.",
    );
  }

  if (!input.connection.publisherAvailable) {
    return resolution(
      base,
      capability,
      "DRAFT",
      "DRAFT_ONLY",
      "AUTOPILOT_PUBLISHER_UNAVAILABLE",
      "Automatic publishing is not available for this platform and format yet.",
    );
  }

  return resolution(
    base,
    capability,
    "AUTOPILOT",
    "ALLOWED",
    "MODE_ALLOWED",
    "This platform can publish this format automatically.",
  );
}
