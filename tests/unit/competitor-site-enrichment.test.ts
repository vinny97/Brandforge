import { describe, expect, it } from "vitest";
import {
  extractCompetitorPageSignals,
  selectCompetitorEnrichmentPages,
  applyEnrichmentToProfile,
} from "@/lib/creative-intelligence/discovery/enrich-competitor-site";
import {
  abstractCreativeStrategyPatterns,
  strategyPatternKeysForStorage,
} from "@/lib/creative-intelligence/creative-strategy-pattern";
import { buildCompetitorSearchQueries } from "@/lib/creative-intelligence/discovery/query-builder";

describe("competitor site enrichment", () => {
  it("selects high-value same-domain pages and skips homepage/legal", () => {
    const pages = selectCompetitorEnrichmentPages({
      homepageUrl: "https://rival.example/",
      links: [
        "https://rival.example/",
        "https://rival.example/pricing",
        "https://rival.example/features",
        "https://rival.example/privacy",
        "https://other.example/pricing",
        "https://rival.example/blog/hello",
      ],
      limit: 2,
    });
    expect(pages).toContain("https://rival.example/pricing");
    expect(pages).toContain("https://rival.example/features");
    expect(pages).not.toContain("https://rival.example/");
    expect(pages).not.toContain("https://rival.example/privacy");
  });

  it("extracts EXTERNAL product, pricing and CTA signals from markdown", () => {
    const signals = extractCompetitorPageSignals({
      url: "https://rival.example/pricing",
      markdown: `
# Pricing
## Starter
£19 / month
## Pro
£49 / month

20% off annual plans. Limited-time offer.

[Get started](/signup)
Shop now for the Growth plan.
Built for marketing teams.
`,
    });
    expect(signals.pricingSignals.join(" ")).toMatch(/19|49|starter|pro/i);
    expect(signals.offers.join(" ")).toMatch(/20%|limited/i);
    expect(signals.ctaHooks.length).toBeGreaterThan(0);
    expect(signals.customerSegments.join(" ")).toMatch(/marketing/i);
  });

  it("applies enrichment offerings onto scraped profile without dropping homepage data", () => {
    const profile = applyEnrichmentToProfile(
      {
        name: "Rival Co",
        websiteUrl: "https://rival.example/",
        domain: "rival.example",
        offerings: ["Core plan"],
        positioning: "Automation for teams",
      },
      {
        sourceScope: "EXTERNAL",
        pagesScraped: ["https://rival.example/", "https://rival.example/pricing"],
        products: ["Growth kit"],
        services: [],
        pricingSignals: ["£19"],
        offers: ["20% off"],
        ctaHooks: ["Get started"],
        contentThemes: ["Pricing"],
        customerSegments: ["teams"],
        socialLinks: [],
        positioning: "Automation for teams",
        confidence: 0.7,
      },
    );
    expect(profile.offerings).toEqual(
      expect.arrayContaining(["Core plan", "Growth kit"]),
    );
    expect(profile.positioning).toMatch(/automation/i);
  });
});

describe("creative strategy pattern abstraction", () => {
  it("maps urgency and offer signals to abstract patterns", () => {
    const patterns = abstractCreativeStrategyPatterns({
      objective: "PROMOTION",
      hookType: "urgency",
      hookFormula: "Ends soon — limited time offer",
      ctaStyle: "shop_now",
      visualStyle: ["product"],
      layoutStyle: ["product_plus_discount"],
      primaryAngle: "limited_time",
      secondaryAngles: [],
      format: "STATIC",
      confidenceScore: 0.8,
    });
    const keys = strategyPatternKeysForStorage(patterns);
    expect(keys.some((key) => /urgency|limited_time|offer/i.test(key))).toBe(
      true,
    );
    expect(patterns.every((item) => item.sourceScope === "EXTERNAL")).toBe(
      true,
    );
    expect(
      patterns.every((item) => item.adaptationGuidance.length > 10),
    ).toBe(true);
  });

  it("maps social proof signals without retaining copy", () => {
    const patterns = abstractCreativeStrategyPatterns({
      objective: "SOCIAL_PROOF",
      proofMechanism: "customer testimonial",
      hookFormula: "See why teams switch",
      visualStyle: [],
      layoutStyle: [],
      secondaryAngles: [],
      format: "CAROUSEL",
      confidenceScore: 0.7,
    });
    expect(
      patterns.some(
        (item) =>
          item.pattern === "social_proof" ||
          item.pattern === "testimonial_proof",
      ),
    ).toBe(true);
    expect(patterns[0]?.visualFormat).toBe("multi_slide_story");
  });
});

describe("competitor query generation by scope", () => {
  it("builds SaaS queries including alternatives phrasing", () => {
    const built = buildCompetitorSearchQueries({
      businessName: "BrandForge",
      industry: "social media management",
      businessType: "SaaS",
      businessModel: "saas",
      targetAudience: "small businesses",
      offerings: ["AI content planning"],
      countryCode: "GB",
    });
    expect(built.scope).toBe("SAAS");
    expect(built.queries.some((q) => /alternatives/i.test(q))).toBe(true);
    expect(built.queries.some((q) => /SaaS|software|platform/i.test(q))).toBe(
      true,
    );
  });

  it("builds local queries with place context", () => {
    const built = buildCompetitorSearchQueries({
      businessName: "Treat Street",
      industry: "dessert shop",
      businessType: "RESTAURANT",
      offerings: ["waffles"],
      location: "Milton Keynes",
      countryCode: "GB",
    });
    expect(["LOCAL", "REGIONAL"]).toContain(built.scope);
    expect(built.queries.some((q) => /Milton Keynes/i.test(q))).toBe(true);
  });
});
