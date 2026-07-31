import { describe, expect, it } from "vitest";
import {
  deterministicBusinessDescription,
  validateBusinessDescription,
} from "@/lib/business-research/synthesis";

describe("business description synthesis", () => {
  it("rejects provenance boilerplate at the data boundary", () => {
    expect(validateBusinessDescription({ description: "Public information collected from Treat Street UK's website.", hasOfferingEvidence: true })).toMatchObject({
      valid: false,
      code: "BUSINESS_DESCRIPTION_BOILERPLATE",
    });
  });

  it("requires evidence of an offering instead of inventing a profile", () => {
    expect(validateBusinessDescription({ description: "Treat Street UK is a local dessert business.", hasOfferingEvidence: false })).toMatchObject({
      valid: false,
      code: "BUSINESS_DESCRIPTION_MISSING_OFFERING",
    });
  });

  it("builds an evidence-only fallback when products are known", () => {
    const description = deterministicBusinessDescription({
      name: "Treat Street UK",
      category: "Dessert",
      products: ["Waffles", "Crepes", "Milkshakes"],
      services: [],
    });
    expect(description).toContain("offering Waffles, Crepes, Milkshakes");
    expect(validateBusinessDescription({ description, hasOfferingEvidence: true }).valid).toBe(true);
  });

  it("uses the canonical homepage title when explicit offerings are unavailable", () => {
    const description = deterministicBusinessDescription({
      name: "Blacklock",
      category: "Restaurant",
      products: [],
      services: [],
      sourceTitle:
        "Blacklock | Steak and Chophouse in London, Manchester and Birmingham",
    });
    expect(description).toBe(
      "Blacklock is a restaurant focused on steak and chophouse in London, Manchester and Birmingham.",
    );
    expect(
      validateBusinessDescription({
        description,
        hasOfferingEvidence: true,
      }).valid,
    ).toBe(true);
  });
});
