import { describe, expect, it } from "vitest";
import { qualifyRendrKitTemplate, isLogicalFourByFive } from "@/lib/templates/rendrkit-qualification";
import type { UnifiedTemplate } from "@/lib/templates/unified-registry";

const template = (overrides: Partial<UnifiedTemplate> = {}): UnifiedTemplate => ({
  id: "rendrkit:photo-top", provider: "RENDRKIT", providerTemplateId: "photo-top",
  templateFamily: "SOCIAL_GENERIC", creativeContext: "ORGANIC_SOCIAL", businessTypes: ["GENERIC"],
  contentPurposes: ["AWARENESS"], marketingGoals: ["ENGAGEMENT"], supportedPlatforms: ["INSTAGRAM"],
  requiredSlots: ["heading"], optionalSlots: ["subheading"], assetSemantics: { needsPhoto: true },
  status: "DRAFT", ...overrides,
});

describe("RendrKit template qualification", () => {
  it("qualifies only real-image templates with semantic copy slots", () => {
    expect(qualifyRendrKitTemplate(template()).status).toBe("QUALIFIED_FOR_QA");
  });
  it("rejects stock-only templates", () => {
    expect(qualifyRendrKitTemplate(template({ assetSemantics: { needsPhoto: false } })).status).toBe("REJECTED_SLOT_MODEL");
  });
  it("rejects promotional stock templates", () => {
    expect(qualifyRendrKitTemplate(template({ id: "rendrkit:flash-sale" })).status).toBe("REJECTED_AD_STYLE");
  });
  it("accepts a 2x 4:5 output as logically correct", () => {
    expect(isLogicalFourByFive(2160, 2700)).toBe(true);
  });
});
