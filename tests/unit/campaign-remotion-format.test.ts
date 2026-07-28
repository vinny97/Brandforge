import { getFormatCapability, resolvePublishingCapability } from "@/lib/social/capabilities";
import { describe, expect, it } from "vitest";
describe("Campaign Remotion format", () => {
  it("can be planned but always requires review and cannot enter Autopilot", () => {
    expect(getFormatCapability("INSTAGRAM", "LIGHTWEIGHT_MOTION_VIDEO")).toMatchObject({ canPlan: true, requiresApproval: true, allowsAutopilot: false });
    expect(resolvePublishingCapability({ provider: "INSTAGRAM", format: "LIGHTWEIGHT_MOTION_VIDEO", requestedMode: "AUTOPILOT", connection: { status: "ACTIVE", publisherAvailable: true } })).toMatchObject({ effectiveMode: "DRAFT", state: "DRAFT_ONLY" });
  });
});
