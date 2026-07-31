import { describe, expect, it } from "vitest";
import {
  deterministicBusinessDescription,
  meaningfulOfferingCandidates,
  sourceBusinessDescription,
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

  it("prefers a canonical homepage description over disconnected feature labels", () => {
    const description = deterministicBusinessDescription({
      name: "Influocial",
      category: "SaaS",
      products: ["Improved onboarding", "ROI reporting - Secure"],
      services: ["focused briefs"],
      sourceDescription:
        "Influocial helps e-commerce brands launch creator campaigns, get campaign-matched creator suggestions, manage proposals, and turn approved content into ad-ready assets without spreadsheets. Learn more about the platform.",
    });
    expect(description).toBe(
      "Influocial helps e-commerce brands launch creator campaigns, get campaign-matched creator suggestions, manage proposals, and turn approved content into ad-ready assets without spreadsheets.",
    );
  });

  it("removes navigation, template, and malformed feature fragments", () => {
    expect(
      meaningfulOfferingCandidates([
        "Campaign creation",
        "Creator management",
        "Improved onboarding",
        "client management - Marketing attribution",
        "ROI reporting - Secure",
        "Get started ## Build a complete website using the assistance {=$span-text}",
        "creatively",
      ]),
    ).toEqual(["Campaign creation", "Creator management"]);
    expect(
      sourceBusinessDescription("Start your free trial and learn more"),
    ).toBeNull();
    expect(
      validateBusinessDescription({
        description:
          "Influocial is a SaaS business offering focused briefs, Improved onboarding, client management - Marketing attribution, ROI reporting - Secure.",
        hasOfferingEvidence: true,
      }),
    ).toMatchObject({
      valid: false,
      code: "BUSINESS_DESCRIPTION_BOILERPLATE",
    });
  });
});
