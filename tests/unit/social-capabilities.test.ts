import { describe, expect, it } from "vitest";
import {
  CAMPAIGN_FORMATS,
  SOCIAL_PROVIDERS,
  getFormatCapability,
  resolvePublishingCapability,
} from "@/lib/social/capabilities";

const activePublisher = { status: "ACTIVE", publisherAvailable: true } as const;
const activeWithoutPublisher = {
  status: "ACTIVE",
  publisherAvailable: false,
} as const;

describe("Campaign publishing capabilities", () => {
  it("has an explicit capability result for every known provider and format", () => {
    for (const provider of SOCIAL_PROVIDERS) {
      for (const format of CAMPAIGN_FORMATS) {
        expect(getFormatCapability(provider, format).format).toBe(format);
        expect(
          resolvePublishingCapability({
            provider,
            format,
            requestedMode: "AUTOPILOT",
            connection: activePublisher,
          }),
        ).toMatchObject({ provider, format });
      }
    }
  });

  it("allows only a verified Instagram static-image publisher to use Autopilot", () => {
    expect(
      resolvePublishingCapability({
        provider: "INSTAGRAM",
        format: "IMAGE",
        requestedMode: "AUTOPILOT",
        connection: activePublisher,
      }),
    ).toMatchObject({
      state: "ALLOWED",
      effectiveMode: "AUTOPILOT",
      code: "MODE_ALLOWED",
    });
  });

  it("requires an active connection and available publisher before Instagram Autopilot", () => {
    expect(
      resolvePublishingCapability({
        provider: "INSTAGRAM",
        format: "IMAGE",
        requestedMode: "AUTOPILOT",
        connection: { status: "MISSING", publisherAvailable: true },
      }),
    ).toMatchObject({
      state: "DRAFT_ONLY",
      effectiveMode: "DRAFT",
      code: "ACTIVE_CONNECTION_REQUIRED",
    });

    expect(
      resolvePublishingCapability({
        provider: "INSTAGRAM",
        format: "IMAGE",
        requestedMode: "AUTOPILOT",
        connection: activeWithoutPublisher,
      }),
    ).toMatchObject({
      state: "DRAFT_ONLY",
      effectiveMode: "DRAFT",
      code: "AUTOPILOT_PUBLISHER_UNAVAILABLE",
    });
  });

  it("keeps non-Campaign publishers honest and never promotes them to Autopilot", () => {
    expect(
      resolvePublishingCapability({
        provider: "FACEBOOK",
        format: "IMAGE",
        requestedMode: "AUTOPILOT",
        connection: activeWithoutPublisher,
      }),
    ).toMatchObject({
      state: "DRAFT_ONLY",
      effectiveMode: "DRAFT",
      code: "AUTOPILOT_PUBLISHER_UNAVAILABLE",
    });

    expect(
      resolvePublishingCapability({
        provider: "TIKTOK",
        format: "UPLOADED_VIDEO",
        requestedMode: "AUTOPILOT",
        connection: activePublisher,
      }),
    ).toMatchObject({
      state: "DRAFT_ONLY",
      effectiveMode: "DRAFT",
      capability: { requiresUserMedia: true, allowsAutopilot: false },
    });
  });

  it("allows approval only where Campaigns can create an approval workflow", () => {
    expect(
      resolvePublishingCapability({
        provider: "FACEBOOK",
        format: "IMAGE",
        requestedMode: "APPROVAL",
        connection: activeWithoutPublisher,
      }),
    ).toMatchObject({ state: "ALLOWED", effectiveMode: "APPROVAL" });

    expect(
      resolvePublishingCapability({
        provider: "TIKTOK",
        format: "UPLOADED_VIDEO",
        requestedMode: "APPROVAL",
        connection: activePublisher,
      }),
    ).toMatchObject({
      state: "ALLOWED",
      effectiveMode: "APPROVAL",
      code: "MODE_ALLOWED",
    });

    expect(
      resolvePublishingCapability({
        provider: "TIKTOK",
        format: "NATIVE_PHOTO_SLIDESHOW",
        requestedMode: "APPROVAL",
        connection: activePublisher,
      }),
    ).toMatchObject({
      state: "ALLOWED",
      effectiveMode: "APPROVAL",
      capability: { canPublish: true },
    });
  });

  it("blocks formats with no end-to-end Campaign path", () => {
    expect(
      resolvePublishingCapability({
        provider: "INSTAGRAM",
        format: "GENERATED_AI_VIDEO",
        requestedMode: "DRAFT",
        connection: activePublisher,
      }),
    ).toMatchObject({
      state: "BLOCKED",
      effectiveMode: "DRAFT",
      code: "FORMAT_UNSUPPORTED",
    });
  });
});
