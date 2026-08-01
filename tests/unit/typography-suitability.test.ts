import { describe, expect, it } from "vitest";

import { isTypographyStrategicallySuitable } from "@/lib/creatives/strategy";
import { defaultFormatForGoal } from "@/lib/creatives/strategy/format-policy";

const base = {
  goal: "announce" as const,
  platform: "INSTAGRAM" as const,
  messageType: "short announcement",
  copyLength: 72,
  evidenceRequirements: ["none" as const],
  recentCreativeHistory: { totalCreatives: 5, typographyCreatives: 1 },
};

describe("intentional typography suitability", () => {
  it("does not choose typography merely because an announcement has no asset", () => {
    expect(defaultFormatForGoal("announce", false, false)).toBe("asset_led");
    expect(defaultFormatForGoal("convert", false, false)).toBe("asset_led");
  });

  it("allows a concise announcement for a varied recent plan", () => {
    expect(isTypographyStrategicallySuitable(base)).toEqual({
      suitable: true,
      reason: "announcement",
      requiresApproval: false,
    });
  });

  it("rejects demonstration, long-copy, evidence and repetition cases", () => {
    expect(
      isTypographyStrategicallySuitable({
        ...base,
        goal: "demonstrate",
        messageType: "product demonstration",
      }).reason,
    ).toBe("message_requires_demonstration");
    expect(
      isTypographyStrategicallySuitable({ ...base, copyLength: 300 }).reason,
    ).toBe("copy_too_long");
    expect(
      isTypographyStrategicallySuitable({
        ...base,
        goal: "build_trust",
        messageType: "customer proof",
        evidenceRequirements: ["verified_external_source_required"],
      }).suitable,
    ).toBe(false);
    expect(
      isTypographyStrategicallySuitable({
        ...base,
        recentCreativeHistory: { totalCreatives: 5, typographyCreatives: 2 },
      }).reason,
    ).toBe("recent_typography_limit_reached");
  });
});
