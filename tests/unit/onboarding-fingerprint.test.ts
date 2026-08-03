import { describe, expect, it } from "vitest";
import {
  normaliseBorderRadius,
  normaliseFontFamily,
  visualFingerprint,
} from "@/lib/onboarding/fingerprint";

describe("onboarding visual fingerprint", () => {
  it("normalises browser-specific values into stable design tokens", () => {
    expect(normaliseBorderRadius("9999px")).toMatchObject({
      shape: "pill",
      radiusToken: "full",
    });
    expect(normaliseBorderRadius(8)).toMatchObject({
      shape: "rounded",
      radiusToken: "md",
    });
    expect(normaliseFontFamily('"Inter", sans-serif')).toMatchObject({
      primary: "Inter",
      token: "sans",
    });
  });

  it("keeps a conservative visual policy with source asset evidence", () => {
    const result = visualFingerprint({
      colours: ["#112233", "broken"],
      headingFont: "Inter, sans-serif",
      bodyFont: null,
      style: "Modern minimal",
      assetIds: ["asset-a"],
    });
    expect(result.colorSystem.primary).toBe("#112233");
    expect(result.evidenceAssetIds).toEqual(["asset-a"]);
    expect(result.forbiddenPatterns).toContain("No neon gradients");
  });
});
