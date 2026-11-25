import { describe, expect, it } from "vitest";

import {
  buildAutopilotEvidenceOpportunities,
  researchOpportunitiesFromSummaries,
  selectAutopilotEvidenceOpportunity,
} from "@/lib/content/autopilot-evidence";
import { varietyDisallowsAiBackground } from "@/lib/creatives/strategy/variety-assignment";

const brand = {
  name: "North & Needle",
  shortDescription: "A neighbourhood salon specialising in colour and cuts.",
  defaultCallToAction: "Book online",
};

describe("Autopilot evidence planning", () => {
  it("turns source-linked deep-research findings into safe post opportunities", () => {
    const opportunities = buildAutopilotEvidenceOpportunities({
      brand,
      researchRuns: [
        {
          result_summary: {
            structuredExtraction: {
              contentOpportunities: [
                {
                  opportunityType: "SERVICE",
                  title: "Balayage appointments",
                  summary:
                    "Colour consultations are available before balayage appointments.",
                  sourceUrls: ["https://example.com/colour"],
                  recommendedFormats: ["STATIC"],
                  relevanceScore: 0.9,
                  evidenceConfidence: 0.88,
                },
              ],
            },
          },
        },
      ],
    });

    expect(opportunities[0]).toMatchObject({
      topic: "Balayage appointments",
      source: "RESEARCH_OPPORTUNITY",
      sourceUrls: ["https://example.com/colour"],
      contentPillar: "Service spotlight",
    });
    expect(opportunities[0]?.captionSeed).toContain("Colour consultations");
  });

  it("rejects inferred proof, testimonial, price and offer opportunities", () => {
    const parsed = researchOpportunitiesFromSummaries([
      {
        result_summary: {
          structuredExtraction: {
            contentOpportunities: [
              {
                opportunityType: "TESTIMONIAL",
                title: "Five-star feedback",
                summary: "Everyone says this is the best salon.",
                sourceUrls: ["https://example.com/reviews"],
                evidenceConfidence: 0.99,
              },
              {
                opportunityType: "OFFER",
                title: "Half price today",
                summary: "A time-limited offer that may no longer be valid.",
                sourceUrls: ["https://example.com/offer"],
                evidenceConfidence: 0.99,
              },
            ],
          },
        },
      },
    ]);
    expect(parsed).toEqual([]);

    const built = buildAutopilotEvidenceOpportunities({
      brand,
      facts: [
        {
          fact_type: "STATISTIC_CLAIM",
          key: "results",
          value_text: "97% better results",
          value_json: {
            safeForContent: true,
            sourceUrl: "https://example.com",
          },
          approval_status: "INFERRED",
          confidence: 0.95,
        },
      ],
    });
    expect(built.some((item) => item.topic === "results")).toBe(false);
  });

  it("allows explicitly confirmed facts while retaining provenance", () => {
    const opportunities = buildAutopilotEvidenceOpportunities({
      brand,
      facts: [
        {
          fact_type: "FAQ",
          key: "patch-test",
          value_text:
            "A patch test is required at least 48 hours before colour services.",
          value_json: { topic: "When do I need a patch test?" },
          approval_status: "CONFIRMED",
          confidence: 0.94,
        },
      ],
    });
    expect(opportunities[0]).toMatchObject({
      source: "CONFIRMED_FACT",
      evidenceType: "FAQ",
      contentPillar: "Helpful answer",
    });
  });

  it.each([
    ["restaurant", "Truffle pasta", "A handmade pasta dish served for dinner."],
    ["barbershop", "Skin fade", "A current barbering service."],
    [
      "SaaS",
      "Shared inbox",
      "A feature for organising customer conversations.",
    ],
    [
      "ecommerce",
      "Linen tote",
      "A reusable linen tote in the current collection.",
    ],
    [
      "local service",
      "Boiler servicing",
      "Annual boiler servicing for local homes.",
    ],
  ])(
    "creates a factual %s fallback from a stored offering",
    (_, name, description) => {
      const opportunities = buildAutopilotEvidenceOpportunities({
        brand: { name: "Example Business", shortDescription: null },
        productsServices: [
          {
            id: `id-${name}`,
            type:
              name === "Shared inbox" || name === "Linen tote"
                ? "PRODUCT"
                : "SERVICE",
            name,
            description,
            url: "https://example.com/offering",
          },
        ],
      });
      expect(opportunities[0]?.headline).toBe(name);
      expect(opportunities[0]?.captionSeed).toBe(description);
      expect(opportunities[0]?.source).toBe("PRODUCT_SERVICE");
    },
  );

  it("uses an approved profile description as the final non-invented fallback", () => {
    const opportunities = buildAutopilotEvidenceOpportunities({ brand });
    expect(opportunities).toHaveLength(1);
    expect(opportunities[0]).toMatchObject({
      source: "BRAND_PROFILE",
      headline: "North & Needle",
      captionSeed: brand.shortDescription,
    });
  });

  it("rotates evidence instead of repeating the first topic", () => {
    const opportunities = buildAutopilotEvidenceOpportunities({
      brand,
      productsServices: [
        {
          id: "1",
          type: "SERVICE",
          name: "Colour",
          description: "Colour service",
        },
        {
          id: "2",
          type: "SERVICE",
          name: "Cuts",
          description: "Cutting service",
        },
        {
          id: "3",
          type: "SERVICE",
          name: "Styling",
          description: "Styling service",
        },
      ],
    });
    const selected: string[] = [];
    for (let index = 0; index < 3; index += 1) {
      const choice = selectAutopilotEvidenceOpportunity({
        opportunities,
        index,
        recentTopics: selected,
      });
      expect(choice).not.toBeNull();
      selected.push(choice!.topic);
    }
    expect(new Set(selected).size).toBe(3);
  });

  it("keeps routine Autopilot visuals on the zero-cost deterministic route", () => {
    expect(
      varietyDisallowsAiBackground(
        "AI supporting visuals are disabled for this Autopilot slot.",
      ),
    ).toBe(true);
    expect(
      varietyDisallowsAiBackground(
        "AI supporting visuals are disabled for this preview slot.",
      ),
    ).toBe(true);
  });
});
