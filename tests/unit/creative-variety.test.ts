import { describe, expect, it } from "vitest";
import {
  scoreCreativeVariety,
  validateCreativeMix,
} from "@/lib/creatives/strategy";
describe("creative variety policy", () => {
  it("penalises format, template, and asset repetition", () =>
    expect(
      scoreCreativeVariety(
        { creativeFormat: "asset_led", templateId: "a", assetIds: ["x"] },
        [{ creativeFormat: "asset_led", templateId: "a", assetIds: ["x"] }],
      ),
    ).toBeLessThan(1));
  it("prevents typography-heavy weekly plans", () =>
    expect(
      validateCreativeMix([
        { creativeFormat: "typography" },
        { creativeFormat: "typography" },
        { creativeFormat: "typography" },
        { creativeFormat: "asset_led" },
      ]).issues,
    ).toContain("TYPOGRAPHY_OVER_REPRESENTED"));
});
