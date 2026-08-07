import { describe, expect, it } from "vitest";
import {
  extractCreativeEvidence,
  extractFounderStoryEvidence,
  extractHowToEvidence,
  extractStatisticClaims,
  safeCreativeEvidenceForContent,
} from "@/lib/business-research/creative-evidence-extractor";
import {
  creativeEvidenceToBrandFactRows,
  creativeEvidenceToFactEvidenceRows,
} from "@/lib/business-research/first-party-knowledge";

describe("CreativeEvidenceExtractor", () => {
  it("builds first-party FAQ, feature and testimonial evidence with sources", () => {
    const pack = extractCreativeEvidence({
      canonicalUrl: "https://example.com/",
      pages: [
        {
          requestedUrl: "https://example.com/faq",
          finalUrl: "https://example.com/faq",
          pageType: "faq",
          headings: [],
          links: [],
          images: [],
          warnings: [],
          markdown: `
## FAQ
### How long does delivery take?
Orders usually arrive in 2–3 working days.

### How do I get started?
Create an account and connect your channels.
`,
        },
        {
          requestedUrl: "https://example.com/about",
          finalUrl: "https://example.com/about",
          pageType: "about",
          headings: [],
          links: [],
          images: [],
          warnings: [],
          markdown:
            "We founded the company in Milton Keynes to bring specialty coffee to the high street. Our story began with a small roastery.",
        },
      ],
      structuredExtraction: {
        features: [
          {
            value: "Same-day local delivery",
            sourceUrl: "https://example.com/features",
            confidenceScore: 0.7,
          },
        ],
        benefits: [
          {
            value: "Stay hydrated on the go",
            sourceUrl: "https://example.com/",
            confidenceScore: 0.6,
          },
        ],
        faqs: [
          {
            question: "How long does delivery take?",
            answer: "Orders usually arrive in 2–3 working days.",
            category: "delivery",
            sourceUrl: "https://example.com/faq",
            confidenceScore: 0.8,
          },
        ],
        testimonials: [
          {
            quote: "Best waffles in town!",
            sourceUrl: "https://example.com/reviews",
            confidenceScore: 0.55,
            verifiedForMarketingUse: false,
          },
        ],
        offers: [
          {
            value: "20% off first order",
            sourceUrl: "https://example.com/",
            confidenceScore: 0.5,
          },
        ],
        valuePropositions: [],
        contentOpportunities: [],
        extractionConfidence: 0.7,
      },
      firecrawlStructuredFacts: {
        businessName: "Example",
        descriptionEvidence: [],
        products: [{ name: "House blend", description: "Weekly roast" }],
        services: [],
        features: [],
        targetCustomers: [],
        locations: ["Milton Keynes"],
        offers: [],
        keyDifferentiators: ["Locally roasted"],
        claims: ["Voted best coffee 2024"],
        faqTopics: [],
        testimonials: [],
        socialProfiles: {},
        brandTerms: ["House blend"],
        contentTopics: ["Coffee brewing tips"],
        sourceUrl: "https://example.com/",
      },
    });

    expect(pack.firstPartyCount).toBeGreaterThan(0);
    expect(pack.items.every((item) => item.sourceScope === "FIRST_PARTY")).toBe(
      true,
    );
    expect(pack.items.some((item) => item.type === "FAQ")).toBe(true);
    expect(pack.items.some((item) => item.type === "FEATURE")).toBe(true);
    expect(pack.items.some((item) => item.type === "TESTIMONIAL")).toBe(true);
    expect(pack.items.some((item) => item.type === "PRODUCT")).toBe(true);
    expect(pack.items.some((item) => item.type === "DIFFERENTIATOR")).toBe(
      true,
    );
    expect(pack.items.some((item) => item.type === "FOUNDER_STORY")).toBe(true);
    expect(pack.items.every((item) => item.sourceUrl && item.key)).toBe(true);

    const safe = safeCreativeEvidenceForContent(pack);
    // Unverified testimonials and marketing claims stay out of auto-content.
    expect(safe.every((item) => item.safeForContent)).toBe(true);
    expect(safe.some((item) => item.type === "TESTIMONIAL")).toBe(false);
    expect(safe.some((item) => item.type === "CLAIM")).toBe(false);
  });

  it("extracts how-to steps and statistic claims from markdown", () => {
    const howTo = extractHowToEvidence(
      `## How to brew better coffee\n- Use fresh beans\n- Grind just before brewing\n- Water at 92C`,
      "https://example.com/guide",
    );
    expect(howTo.length).toBeGreaterThanOrEqual(2);
    expect(howTo[0]?.type).toBe("HOW_TO");
    expect(howTo[0]?.sourceScope).toBe("FIRST_PARTY");

    const stats = extractStatisticClaims(
      "Join 10,000+ customers who trust our delivery. 98% would recommend us.",
      "https://example.com/",
    );
    expect(stats.length).toBeGreaterThan(0);
    expect(stats.every((item) => item.safeForContent === false)).toBe(true);
  });

  it("extracts founder story from about copy", () => {
    const stories = extractFounderStoryEvidence(
      "We founded Hide & Seek in 2019 to create a neighbourhood café. Our story began with weekend pop-ups.",
      "https://example.com/about",
    );
    expect(stories.length).toBeGreaterThan(0);
    expect(stories[0]?.type).toBe("FOUNDER_STORY");
  });

  it("maps evidence into brand_facts and fact_evidence rows", () => {
    const pack = extractCreativeEvidence({
      canonicalUrl: "https://example.com/",
      pages: [],
      structuredExtraction: {
        features: [
          {
            value: "Unlimited campaigns",
            sourceUrl: "https://example.com/features",
            confidenceScore: 0.75,
          },
        ],
        benefits: [],
        faqs: [],
        testimonials: [],
        offers: [],
        valuePropositions: [],
        contentOpportunities: [],
        extractionConfidence: 0.6,
      },
    });
    const facts = creativeEvidenceToBrandFactRows({
      brandId: "brand-1",
      items: pack.items,
    });
    expect(facts[0]).toMatchObject({
      brand_id: "brand-1",
      fact_type: "FEATURE",
      approval_status: "INFERRED",
      origin: "INFERRED",
    });
    expect(facts[0]?.value_json).toMatchObject({
      sourceScope: "FIRST_PARTY",
      safeForContent: true,
    });

    const evidence = creativeEvidenceToFactEvidenceRows({
      workspaceId: "ws-1",
      brandId: "brand-1",
      items: pack.items,
    });
    expect(evidence[0]).toMatchObject({
      workspace_id: "ws-1",
      field_type: "FEATURE",
      confirmation_status: "PROPOSED",
      source_type: "WEBSITE",
    });
  });
});
