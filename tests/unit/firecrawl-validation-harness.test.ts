import { describe, expect, it } from "vitest";
import {
  VALIDATION_FIXTURES,
  estimateFirecrawlCredits,
  operationsFromScan,
  scoreProfileAgainstGroundTruth,
  buildSummaryReport,
  runValidationCase,
  runValidationSuite,
} from "@/lib/business-research/validation";
import type { BusinessResearchResult } from "@/lib/business-research/contracts";

describe("validation fixtures", () => {
  it("covers the required business mix", () => {
    const cats = new Set(VALIDATION_FIXTURES.map((f) => f.category));
    expect(cats.has("saas")).toBe(true);
    expect(cats.has("ecommerce")).toBe(true);
    expect(cats.has("local_service")).toBe(true);
    expect(cats.has("salon_wellness")).toBe(true);
    expect(cats.has("restaurant_hospitality")).toBe(true);
    expect(cats.has("professional_service")).toBe(true);
    expect(cats.has("messy_site")).toBe(true);
    expect(VALIDATION_FIXTURES.length).toBeGreaterThanOrEqual(10);
    expect(VALIDATION_FIXTURES.length).toBeLessThanOrEqual(20);
  });
});

describe("credit estimates", () => {
  it("counts 1 credit per scraped page and map", () => {
    const est = estimateFirecrawlCredits(
      operationsFromScan({ pagesProcessed: 5, mapWasCalled: true }),
    );
    expect(est.estimatedCredits).toBe(6);
  });

  it("counts search as 2 credits per 10 results", () => {
    const est = estimateFirecrawlCredits([
      { kind: "search", pagesOrResults: 12 },
    ]);
    expect(est.estimatedCredits).toBe(4);
  });
});

describe("ground-truth scoring", () => {
  it("passes a correct SaaS-style profile", () => {
    const score = scoreProfileAgainstGroundTruth({
      profile: {
        description:
          "Linear is issue tracking and project management software for product teams.",
        mainOfferings: ["Issue tracking", "Project management", "Roadmaps"],
        targetAudience: "product teams and engineering orgs",
        readinessReady: true,
      },
      groundTruth: {
        sells: "Issue tracking and project management software for product teams",
        mainOfferings: ["Issue tracking", "Project management", "Roadmaps"],
        businessModel: "saas",
        locationMarket: null,
        audienceHints: ["product teams", "engineering"],
        forbiddenOfferings: ["Login"],
      },
    });
    expect(score.autoVerdict).toBe("PASS");
    expect(score.sellsMatch).toBe("yes");
    expect(score.offeringsMatch).toBe("yes");
  });

  it("fails hallucinated offerings on empty commercial site", () => {
    const score = scoreProfileAgainstGroundTruth({
      profile: {
        description: "Example Domain provides innovative solutions.",
        mainOfferings: ["Cloud platform", "AI suite"],
        targetAudience: "everyone",
        readinessReady: true,
      },
      groundTruth: {
        sells: "Placeholder example domain with no real commercial offering",
        mainOfferings: [],
        businessModel: "other",
        locationMarket: null,
        audienceHints: [],
        forbiddenOfferings: ["Innovative solutions"],
      },
    });
    expect(score.autoVerdict).toBe("FAIL");
  });

  it("passes correctly rejecting empty site", () => {
    const score = scoreProfileAgainstGroundTruth({
      profile: {
        description: null,
        mainOfferings: [],
        readinessReady: false,
      },
      groundTruth: {
        sells: "Placeholder",
        mainOfferings: [],
        businessModel: "other",
        locationMarket: null,
        audienceHints: [],
      },
    });
    expect(score.autoVerdict).toBe("PASS");
  });
});

describe("validation runner", () => {
  it("records metrics from an injected scan without network", async () => {
    const fixture = VALIDATION_FIXTURES.find((f) => f.id === "saas-linear")!;
    const now = new Date().toISOString();
    const mockResult: BusinessResearchResult = {
      provider: "FIRECRAWL",
      scanType: "FAST_SCAN",
      requestedUrl: fixture.website,
      canonicalUrl: fixture.website,
      pages: [
        {
          requestedUrl: fixture.website,
          finalUrl: fixture.website,
          pageType: "homepage",
          title: "Linear",
          description: "Issue tracking for modern software teams",
          markdown:
            "# Linear\nIssue tracking and project management for product teams.\n## Product\n- Issue tracking\n- Roadmaps\n- Project management",
          headings: ["Linear", "Product"],
          links: [],
          images: [],
          warnings: [],
        },
        {
          requestedUrl: `${fixture.website}/features`,
          finalUrl: `${fixture.website}/features`,
          pageType: "service",
          title: "Features",
          markdown: "# Features\n- Issue tracking\n- Cycles\n- Roadmaps",
          headings: ["Features"],
          links: [],
          images: [],
          warnings: [],
        },
      ],
      pagesRequested: 5,
      pagesProcessed: 2,
      screenshot: null,
      logoCandidates: [],
      imageCandidates: [],
      faviconUrl: null,
      colours: [],
      fonts: [],
      socialUrls: [],
      products: [{ name: "Issue tracking", description: null, sourceUrl: fixture.website }],
      services: [],
      businessTypeHint: "saas",
      selectedPageUrls: [fixture.website, `${fixture.website}/features`],
      warnings: [],
      startedAt: now,
      completedAt: now,
    };

    const result = await runValidationCase(fixture, {
      scanFn: async () => ({
        result: mockResult,
        mapWasCalled: true,
        geminiModel: "gemini-3.5-flash-lite",
        synthesisProvider: "test",
        scanLatencyMs: 1200,
        synthesisLatencyMs: 400,
      }),
    });

    expect(result.error).toBeNull();
    expect(result.pagesScraped.length).toBe(2);
    expect(result.firecrawlCredits.estimatedCredits).toBeGreaterThanOrEqual(2);
    expect(result.confirmedFactsAltered).toBe(false);
    expect(result.previewGenerationAllowed === result.readinessReady).toBe(true);
    expect(result.humanReview.trustForTwoPreviewPosts).toBeNull();
    expect(["PASS", "PARTIAL", "FAIL"]).toContain(result.autoScore.autoVerdict);
  });

  it("builds a summary report without enabling flags", async () => {
    const { summary, markdown } = await runValidationSuite({
      fixtureIds: ["messy-example-com"],
      live: false,
    });
    expect(summary.flagsEnabled).toBe(false);
    expect(summary.fixtureCount).toBe(1);
    expect(markdown).toMatch(/Primary metric/i);
    expect(markdown).toMatch(/production flags remain/i);
  });
});

describe("summary aggregation", () => {
  it("computes pass rates", () => {
    const report = buildSummaryReport({
      mode: "dry",
      cases: [
        {
          fixtureId: "a",
          businessName: "A",
          website: "https://a.example",
          category: "saas",
          detectedBusinessModel: "saas",
          generatedDescription: "x",
          mainOfferings: ["y"],
          targetAudience: null,
          locationMarket: null,
          confidence: 0.8,
          readinessReady: true,
          readinessReasons: [],
          previewGenerationAllowed: true,
          pagesMapped: [],
          pagesScraped: [],
          homepageOnly: false,
          secondaryPagesHelped: true,
          firecrawlCredits: {
            estimatedCredits: 5,
            measuredCredits: null,
            breakdown: [],
            notes: [],
          },
          geminiModel: null,
          synthesisProvider: null,
          scanLatencyMs: 1000,
          synthesisLatencyMs: 500,
          totalLatencyMs: 1500,
          unsupportedClaims: [],
          confirmedFactsAltered: false,
          confirmedFactsNotes: "",
          autoScore: {
            sellsMatch: "yes",
            offeringsMatch: "yes",
            audienceInvented: "no",
            unsupportedClaims: [],
            forbiddenOfferingHits: [],
            readinessAlignedWithTruth: true,
            autoVerdict: "PASS",
            autoReasons: [],
            score0to100: 90,
          },
          humanReview: {
            accuratelyExplainsWhatTheySell: null,
            offeringsCorrect: null,
            inventedAudience: null,
            trustForTwoPreviewPosts: null,
            reviewerNotes: null,
          },
          finalVerdict: "PASS",
          error: null,
          warnings: [],
          ranLive: false,
          timestamp: new Date().toISOString(),
        },
      ],
    });
    expect(report.passRate).toBe(1);
    expect(report.averageFirecrawlCredits).toBe(5);
  });
});
