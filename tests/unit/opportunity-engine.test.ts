import { describe, expect, it } from "vitest";
import { mergeCandidates } from "@/lib/opportunities/merge";
import {
  OpportunityScoringService,
  opportunityFingerprint,
  priorityForScore,
} from "@/lib/opportunities/scoring";
import { isEligibleOpportunity } from "@/lib/opportunities/eligibility";
import type {
  CandidateOpportunity,
  OpportunityProviderInput,
} from "@/lib/opportunities/types";
import {
  WeatherOpportunityProvider,
  SportsOpportunityProvider,
} from "@/lib/opportunities/providers/context-providers";
import { CampaignOpportunityProvider } from "@/lib/opportunities/providers/campaign-provider";

const now = new Date("2026-07-26T12:00:00.000Z");

function candidate(
  overrides: Partial<CandidateOpportunity> = {},
): CandidateOpportunity {
  return {
    candidateKey: "candidate",
    brandId: "brand-1",
    sourceId: "source-1",
    source: "TEST",
    title: "Sunny Sunday",
    summary: "Promote the terrace.",
    category: "WEATHER",
    confidence: 0.9,
    startsAt: new Date("2026-07-27T10:00:00.000Z"),
    expiresAt: new Date("2026-07-27T23:59:00.000Z"),
    mergeKeys: ["outdoor"],
    subjects: ["sunny"],
    recommendedFormats: ["INSTAGRAM_POST", "STORY"],
    context: {},
    products: [],
    services: [],
    matches: {},
    ...overrides,
  };
}

describe("Opportunity scoring", () => {
  it("applies every deterministic rule once and caps the score at 100", () => {
    const scored = new OpportunityScoringService().score(
      candidate({
        matches: {
          businessCategory: true,
          businessGoal: true,
          contextPreference: true,
          websiteOffering: true,
          seasonalProduct: true,
        },
      }),
      now,
    );
    expect(scored.score).toBe(100);
    expect(scored.priority).toBe("HIGH");
    expect(scored.reasons.map((item) => item.code)).toEqual(
      expect.arrayContaining([
        "BUSINESS_CATEGORY",
        "BUSINESS_GOAL",
        "CONTEXT_PREFERENCE",
        "WEBSITE_OFFERING",
        "WITHIN_24_HOURS",
        "SEASONAL_PRODUCT",
        "HIGH_CONFIDENCE",
      ]),
    );
    expect(scored.reasons.every((item) => item.source && item.evidence)).toBe(
      true,
    );
  });

  it("uses the exact priority boundaries", () => {
    expect(priorityForScore(0)).toBe("LOW");
    expect(priorityForScore(39)).toBe("LOW");
    expect(priorityForScore(40)).toBe("MEDIUM");
    expect(priorityForScore(69)).toBe("MEDIUM");
    expect(priorityForScore(70)).toBe("HIGH");
    expect(priorityForScore(100)).toBe("HIGH");
  });

  it("adds explainable business-model fit without weakening eligibility", () => {
    const scored = new OpportunityScoringService().score(
      candidate({ category: "PRODUCT" }),
      now,
      {
        businessModel: "saas",
        businessModelConfidence: 0.8,
        customerConfirmed: false,
      },
    );
    expect(scored.reasons).toContainEqual(
      expect.objectContaining({
        code: "BUSINESS_MODEL_FIT",
        points: 10,
        source: "BUSINESS_CLASSIFICATION",
      }),
    );
  });

  it("does not add a model-fit boost to an unrelated category", () => {
    const scored = new OpportunityScoringService().score(
      candidate({ category: "WEATHER" }),
      now,
      {
        businessModel: "saas",
        businessModelConfidence: 1,
        customerConfirmed: true,
      },
    );
    expect(scored.reasons.map((item) => item.code)).not.toContain(
      "BUSINESS_MODEL_FIT",
    );
  });

  it("awards this-week points only outside the first 24 hours", () => {
    const service = new OpportunityScoringService();
    const soon = service.score(candidate(), now);
    const later = service.score(
      candidate({
        startsAt: new Date("2026-07-30T12:00:00.000Z"),
        expiresAt: new Date("2026-07-30T23:00:00.000Z"),
      }),
      now,
    );
    expect(
      soon.reasons.find((item) => item.code === "WITHIN_24_HOURS")?.points,
    ).toBe(20);
    expect(
      later.reasons.find((item) => item.code === "THIS_WEEK")?.points,
    ).toBe(10);
  });

  it("treats an opportunity already active today as within 24 hours", () => {
    const active = new OpportunityScoringService().score(
      candidate({
        startsAt: new Date("2026-07-26T00:00:00.000Z"),
        expiresAt: new Date("2026-07-27T00:00:00.000Z"),
      }),
      now,
    );
    expect(active.reasons.some((item) => item.code === "WITHIN_24_HOURS")).toBe(
      true,
    );
  });

  it("produces stable fingerprints and deterministic ranking", () => {
    const first = candidate();
    const second = candidate({
      candidateKey: "another-runtime-key",
      mergeKeys: ["outdoor", "sunny"],
      subjects: ["sunny"],
    });
    expect(opportunityFingerprint(first)).toBe(opportunityFingerprint(first));
    const service = new OpportunityScoringService();
    expect(service.rank([first, second], now)).toEqual(
      service.rank([first, second], now),
    );
  });
});

describe("Customer-facing opportunity eligibility", () => {
  const score = (input: CandidateOpportunity) =>
    new OpportunityScoringService().score(input, now);

  it("rejects a generic weather signal with no verified business support", () => {
    expect(
      isEligibleOpportunity(
        score(
          candidate({
            source: "OPEN_METEO",
            matches: { businessCategory: true, businessGoal: true },
            context: { freshness: { stale: false } },
          }),
        ),
      ),
    ).toBe(false);
  });

  it("allows an external signal only when it supports a verified offering", () => {
    expect(
      isEligibleOpportunity(
        score(
          candidate({
            source: "OPEN_METEO",
            products: ["Outdoor lunch menu"],
            matches: {
              businessCategory: true,
              businessGoal: true,
              websiteOffering: true,
            },
            context: { freshness: { stale: false } },
          }),
        ),
      ),
    ).toBe(true);
  });

  it("rejects stale external context even when an offering matches", () => {
    expect(
      isEligibleOpportunity(
        score(
          candidate({
            source: "OPEN_METEO",
            products: ["Outdoor lunch menu"],
            matches: { websiteOffering: true },
            context: { freshness: { stale: true } },
          }),
        ),
      ),
    ).toBe(false);
  });
});

describe("Opportunity merging", () => {
  it("combines overlapping candidates with a shared subject", () => {
    const weather = candidate();
    const website = candidate({
      candidateKey: "terrace",
      sourceId: "website:terrace",
      source: "WEBSITE_INTELLIGENCE",
      title: "Put the terrace in the spotlight",
      category: "SERVICE",
      confidence: 0.85,
      startsAt: undefined,
      expiresAt: new Date("2026-08-20T00:00:00.000Z"),
      subjects: ["terrace"],
      services: ["Outdoor terrace"],
      matches: { websiteOffering: true },
    });
    const merged = mergeCandidates([weather, website]);
    expect(merged).toHaveLength(1);
    expect(merged[0].title).toContain("Outdoor terrace");
    expect(merged[0].services).toEqual(["Outdoor terrace"]);
    expect(merged[0].matches.websiteOffering).toBe(true);
  });

  it("keeps unrelated candidates isolated", () => {
    const merged = mergeCandidates([
      candidate(),
      candidate({
        sourceId: "sports:arsenal",
        title: "Arsenal tonight",
        category: "SPORTS",
        mergeKeys: ["arsenal"],
        subjects: ["arsenal"],
      }),
    ]);
    expect(merged).toHaveLength(2);
  });
});

describe("Opportunity provider isolation", () => {
  const input = {
    brandId: "brand-1",
    now,
    knowledge: {
      businessProfile: {
        businessType: "SPORTS_BAR",
        industryTags: [],
        name: "The Match",
        industry: "Hospitality",
        shortDescription: null,
        detailedDescription: null,
        websiteUrl: null,
      },
      voice: {
        summary: null,
        guidelines: null,
        requiredPhrases: [],
        prohibitedWords: [],
      },
      audience: { description: "Local football fans" },
      goals: [{ goalType: "INCREASE_WALK_INS", priority: 5 }],
      contextPreferences: [
        { category: "WEATHER", enabled: true, priority: 3 },
        { category: "FOOTBALL", enabled: true, priority: 5 },
      ],
      primaryLocation: null,
      sportsInterests: [],
      seasonalProducts: [],
      operatingHours: [],
      localEvents: [],
      assets: {
        logoAssetId: null,
        primaryColour: "#000000",
        secondaryColour: "#ffffff",
        accentColour: "#ff0000",
        visualStyle: null,
      },
      products: [],
      services: [],
    },
    campaigns: [],
    signals: [
      {
        id: "weather:1",
        category: "WEATHER",
        type: "WEATHER",
        title: "Sunny, 24°C",
        startsAt: "2026-07-27T00:00:00.000Z",
        endsAt: null,
        timezone: "Europe/London",
        facts: { condition: "Sunny" },
        source: "OPEN_METEO",
        observedAt: now.toISOString(),
        expiresAt: "2026-07-27T23:59:00.000Z",
        relevancePriority: 30,
        matchReasons: ["Weather for London"],
        freshness: {
          provider: "OPEN_METEO",
          observedAt: now.toISOString(),
          expiresAt: "2026-07-27T23:59:00.000Z",
          stale: false,
        },
      },
      {
        id: "sports:1",
        category: "FOOTBALL",
        type: "SPORTS",
        title: "Arsenal vs Chelsea",
        startsAt: "2026-07-27T19:45:00.000Z",
        endsAt: null,
        timezone: "Europe/London",
        facts: { participants: ["Arsenal", "Chelsea"] },
        source: "THESPORTSDB",
        observedAt: now.toISOString(),
        expiresAt: "2026-07-27T19:45:00.000Z",
        relevancePriority: 55,
        matchReasons: ["Matches Arsenal"],
        freshness: {
          provider: "THESPORTSDB",
          observedAt: now.toISOString(),
          expiresAt: "2026-07-27T19:45:00.000Z",
          stale: false,
        },
      },
    ],
  } satisfies OpportunityProviderInput;

  it("lets weather and sports providers consume only their own signals", async () => {
    const weather = await new WeatherOpportunityProvider().collect(input);
    const sports = await new SportsOpportunityProvider().collect(input);
    expect(weather.map((item) => item.sourceId)).toEqual(["weather:1"]);
    expect(sports.map((item) => item.sourceId)).toEqual(["sports:1"]);
    expect(weather[0].expiresAt.toISOString()).toBe("2026-07-28T00:00:00.000Z");
    expect(sports[0].expiresAt.toISOString()).toBe("2026-07-27T19:45:00.000Z");
  });

  it("does not let unapproved website extraction support an external signal", async () => {
    const candidates = await new WeatherOpportunityProvider().collect({
      ...input,
      knowledge: {
        ...input.knowledge,
        products: [
          {
            id: "product-1",
            type: "PRODUCT",
            name: "Outdoor table package",
            provenance: "INFERRED",
          },
        ],
      },
    });
    const scored = new OpportunityScoringService().score(candidates[0], now);
    expect(scored.supports).toEqual([]);
    expect(isEligibleOpportunity(scored)).toBe(false);
  });

  it("accepts a customer-confirmed offering as external-signal support", async () => {
    const candidates = await new WeatherOpportunityProvider().collect({
      ...input,
      knowledge: {
        ...input.knowledge,
        products: [
          {
            id: "product-1",
            type: "PRODUCT",
            name: "Outdoor table package",
            provenance: "CONFIRMED",
          },
        ],
      },
    });
    const scored = new OpportunityScoringService().score(candidates[0], now);
    expect(scored.supports).toEqual([
      { type: "PRODUCT", label: "Outdoor table package" },
    ]);
    expect(isEligibleOpportunity(scored)).toBe(true);
  });
});

describe("Campaign opportunities", () => {
  it("creates a grounded recommendation from an active campaign", async () => {
    const result = await new CampaignOpportunityProvider().collect({
      brandId: "brand-1",
      now,
      knowledge: {
        businessProfile: {
          businessType: "CAFE",
          industryTags: [],
          name: "North Street Coffee",
          industry: null,
          shortDescription: null,
          detailedDescription: null,
          websiteUrl: null,
        },
        voice: {
          summary: null,
          guidelines: null,
          requiredPhrases: [],
          prohibitedWords: [],
        },
        audience: { description: null },
        goals: [],
        contextPreferences: [],
        primaryLocation: null,
        sportsInterests: [],
        seasonalProducts: [],
        operatingHours: [],
        localEvents: [],
        assets: {
          logoAssetId: null,
          primaryColour: "#000000",
          secondaryColour: "#ffffff",
          accentColour: "#ff0000",
          visualStyle: null,
        },
        products: [],
        services: [],
      },
      signals: [],
      campaigns: [
        {
          id: "campaign-1",
          name: "Summer lunch launch",
          objective: "Increase bookings",
          offer: "New weekday lunch menu",
          startDate: "2026-07-26",
          endDate: "2026-08-15",
        },
      ],
    });
    expect(result[0].supports).toEqual([
      { type: "CAMPAIGN", id: "campaign-1", label: "Summer lunch launch" },
    ]);
    expect(
      isEligibleOpportunity(
        new OpportunityScoringService().score(result[0], now),
      ),
    ).toBe(true);
  });
});
