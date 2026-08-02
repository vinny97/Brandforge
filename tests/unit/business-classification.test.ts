import { describe, expect, it } from "vitest";
import { deriveBusinessClassification } from "@/lib/content-intelligence/classification";

describe("business classification", () => {
  it("proposes an explainable SaaS classification from product pages", () => {
    const result = deriveBusinessClassification({
      workspaceId: "workspace-1",
      brandId: "brand-1",
      brand: {
        name: "Signal",
        shortDescription: "A platform for creator campaign intelligence.",
      },
      pages: [
        {
          url: "https://example.com/signal",
          title: "Signal feature",
          content:
            "See creator campaign dashboards, compare workflows and subscribe monthly.",
        },
      ],
    });

    expect(result.businessModel).toBe("saas");
    expect(result.industry).toBe("software");
    expect(result.characteristics).toEqual(
      expect.arrayContaining([
        "online",
        "subscription",
        "business_to_business",
      ]),
    );
    expect(result.sourceEvidence).toEqual([
      { url: "https://example.com/signal", label: "Signal feature" },
    ]);
  });

  it("distinguishes a local emergency service from ecommerce", () => {
    const result = deriveBusinessClassification({
      workspaceId: "workspace-1",
      brandId: "brand-1",
      brand: { name: "Northside Plumbing" },
      pages: [
        {
          url: "https://example.com/emergency-plumber",
          title: "Emergency plumber in Manchester",
          content:
            "Request a quote for same day boiler repairs, installation and emergency call-outs across Manchester.",
        },
      ],
    });

    expect(result.businessModel).toBe("local_service");
    expect(result.industry).toBe("plumbing");
    expect(result.characteristics).toEqual(
      expect.arrayContaining([
        "local",
        "emergency_service",
        "location_sensitive",
      ]),
    );
  });

  it("keeps an uncertain site as a reviewable other classification", () => {
    const result = deriveBusinessClassification({
      workspaceId: "workspace-1",
      brandId: "brand-1",
      brand: { name: "Acme" },
      pages: [],
    });

    expect(result.businessModel).toBe("other");
    expect(result.businessModelConfidence).toBeLessThan(0.5);
    expect(result.reasoningSummary).toContain("needs review");
  });
});
