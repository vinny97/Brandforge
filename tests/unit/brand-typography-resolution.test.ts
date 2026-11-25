import { describe, expect, it } from "vitest";

import { resolveBrandTypography } from "@/lib/creatives/html-renderer/brand-typography";

describe("brand typography resolution", () => {
  it("uses an exact bundled website font when available", async () => {
    const typography = await resolveBrandTypography({
      headingFont: '"Playfair Display", serif',
      bodyFont: "DM Sans, sans-serif",
      visualStyle: "premium editorial",
      industry: "beauty salon",
    });
    expect(typography.provenance).toMatchObject({
      resolvedHeadingFont: "Playfair Display",
      resolvedBodyFont: "DM Sans",
      headingMatchMode: "exact",
      bodyMatchMode: "exact",
      source: "bundled-open-fonts",
    });
    expect(typography.fontFacesCss).toContain("data:font/woff2;base64,");
  });

  it("uses a deterministic modern analogue for an unavailable SaaS font", async () => {
    const typography = await resolveBrandTypography({
      headingFont: "Circular Std",
      bodyFont: "Inter",
      visualStyle: "modern minimal technology",
      industry: "SaaS",
    });
    expect(typography.provenance.resolvedHeadingFont).toBe("Manrope");
    expect(typography.provenance.headingMatchMode).toBe("analogue");
    expect(typography.provenance.requestedHeadingFont).toBe("Circular Std");
  });

  it("gives food and hospitality brands a warmer default without pretending it is exact", async () => {
    const typography = await resolveBrandTypography({
      visualStyle: "friendly and colourful",
      industry: "independent cafe and bakery",
    });
    expect(typography.provenance.resolvedHeadingFont).toBe("Fraunces");
    expect(typography.provenance.headingMatchMode).toBe("default");
    expect(typography.provenance.resolvedBodyFont).toBe("DM Sans");
  });
});
