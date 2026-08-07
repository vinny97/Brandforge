/**
 * Phase 1 validation runner — scan + synthesis + readiness only.
 * Does not enable production flags or write customer DB rows.
 *
 * Note: live/synthesis paths dynamically import server-only modules so the
 * dry CLI can run without Next.js server context.
 */

import type { BusinessResearchResult } from "../contracts";
import {
  estimateFirecrawlCredits,
  operationsFromScan,
} from "./credits";
import {
  emptyHumanReview,
  scoreProfileAgainstGroundTruth,
  type ProfileUnderTest,
} from "./score";
import type { ValidationFixture } from "./fixtures";
import type { ValidationCaseResult } from "./types";
import { buildSummaryReport, formatSummaryMarkdown } from "./report";
import { selectFixtures } from "./fixtures";

export type RunValidationOptions = {
  /** Live Firecrawl + synthesis. Default false (dry structural run). */
  live?: boolean;
  fixtureIds?: string[];
  firecrawlApiKey?: string;
  pageBudget?: number;
  /**
   * Optional injection for tests — bypass live provider.
   */
  scanFn?: (fixture: ValidationFixture) => Promise<{
    result: BusinessResearchResult;
    mapWasCalled?: boolean;
    geminiModel?: string | null;
    synthesisProvider?: string | null;
    scanLatencyMs: number;
    synthesisLatencyMs: number;
    profile?: {
      description: string | null;
      offerings: string[];
      audiences: string[];
      category: string | null;
      location: string | null;
      businessModel: string | null;
      confidence: number;
    };
  }>;
};

function emptyScanResult(website: string): BusinessResearchResult {
  const now = new Date().toISOString();
  return {
    provider: "FIRECRAWL",
    scanType: "FAST_SCAN",
    requestedUrl: website,
    canonicalUrl: website,
    pages: [],
    pagesRequested: 0,
    pagesProcessed: 0,
    screenshot: null,
    logoCandidates: [],
    imageCandidates: [],
    faviconUrl: null,
    colours: [],
    fonts: [],
    socialUrls: [],
    products: [],
    services: [],
    warnings: ["DRY_RUN_NO_SCAN"],
    startedAt: now,
    completedAt: now,
  };
}

type SynthProfile = {
  description: string | null;
  offerings: string[];
  audiences: string[];
  category: string | null;
  location: string | null;
  businessModel: string | null;
  confidence: number;
};

async function synthesizeFromResult(
  fixture: ValidationFixture,
  result: BusinessResearchResult,
): Promise<{ profile: SynthProfile; synthesisLatencyMs: number }> {
  const { buildBusinessEvidencePack } = await import("../business-facts");
  const { synthesizeBusinessProfileFromEvidence } = await import(
    "../fact-synthesis"
  );

  const pack = buildBusinessEvidencePack({
    businessName: fixture.businessName,
    industry: null,
    sources: result.pages.map((page) => ({
      source_title: page.title ?? null,
      source_url: page.finalUrl,
      extracted_text: page.markdown ?? null,
      metadata: { description: page.description ?? null },
    })),
    summaryOfferings: [
      ...result.products.map((p) => ({ name: p.name, type: "PRODUCT" })),
      ...result.services.map((p) => ({ name: p.name, type: "SERVICE" })),
    ],
    firecrawlStructuredFacts: result.firecrawlStructuredFacts
      ? {
          descriptionEvidence:
            result.firecrawlStructuredFacts.descriptionEvidence,
          products: result.firecrawlStructuredFacts.products,
          services: result.firecrawlStructuredFacts.services,
          features: result.firecrawlStructuredFacts.features,
          targetCustomers: result.firecrawlStructuredFacts.targetCustomers,
          businessModel: result.firecrawlStructuredFacts.businessModel,
          locations: result.firecrawlStructuredFacts.locations,
          offers: result.firecrawlStructuredFacts.offers,
          keyDifferentiators:
            result.firecrawlStructuredFacts.keyDifferentiators,
          claims: result.firecrawlStructuredFacts.claims,
          sourceUrl: result.firecrawlStructuredFacts.sourceUrl,
        }
      : null,
    extractionConfidence:
      result.structuredExtraction?.extractionConfidence ?? null,
  });

  const t0 = Date.now();
  const profile = await synthesizeBusinessProfileFromEvidence(pack);
  return {
    profile: {
      description: profile.description,
      offerings: profile.offerings,
      audiences: profile.audiences,
      category: profile.category,
      location: profile.location,
      businessModel: profile.businessModel,
      confidence: profile.confidence,
    },
    synthesisLatencyMs: Date.now() - t0,
  };
}

async function liveScan(
  fixture: ValidationFixture,
  options: RunValidationOptions,
) {
  const apiKey =
    options.firecrawlApiKey?.trim() ||
    process.env.FIRECRAWL_API_KEY?.trim() ||
    process.env.FIRECRAWL_API_KEY_2?.trim();
  if (!apiKey) {
    throw new Error(
      "Live validation requires FIRECRAWL_API_KEY (or pass firecrawlApiKey).",
    );
  }

  const { FirecrawlBusinessResearchProvider } = await import(
    "../providers/firecrawl"
  );
  const provider = new FirecrawlBusinessResearchProvider(apiKey);

  const pageBudget = options.pageBudget ?? 5;
  const scanStarted = Date.now();
  const result = await provider.runFastScan({
    workspaceId: "validation",
    brandId: "validation",
    requestedUrl: fixture.website,
    scanType: "FAST_SCAN",
    pageBudget,
    scanVersion: "validation-v1",
    pageSelectionVersion: "validation-pages-v1",
    idempotencyKey: `validation:${fixture.id}:${Date.now()}`,
  });
  const scanLatencyMs = Date.now() - scanStarted;

  const mapWasCalled =
    result.warnings.some((w) => /MAP/i.test(w)) || result.pagesProcessed > 1;

  const { profile, synthesisLatencyMs } = await synthesizeFromResult(
    fixture,
    result,
  );

  return {
    result,
    mapWasCalled,
    geminiModel:
      process.env.GEMINI_BUSINESS_PROFILE_MODEL ?? "gemini-3.5-flash-lite",
    synthesisProvider: "completeStructuredJson",
    scanLatencyMs,
    synthesisLatencyMs,
    profile,
  };
}

export async function runValidationCase(
  fixture: ValidationFixture,
  options: RunValidationOptions = {},
): Promise<ValidationCaseResult> {
  const timestamp = new Date().toISOString();
  const isLive = Boolean(options.live);

  try {
    let result: BusinessResearchResult;
    let mapWasCalled = false;
    let geminiModel: string | null = null;
    let synthesisProvider: string | null = null;
    let scanLatencyMs = 0;
    let synthesisLatencyMs = 0;
    let profile: SynthProfile | null = null;

    if (options.scanFn) {
      const scanned = await options.scanFn(fixture);
      result = scanned.result;
      mapWasCalled = Boolean(scanned.mapWasCalled);
      geminiModel = scanned.geminiModel ?? null;
      synthesisProvider = scanned.synthesisProvider ?? null;
      scanLatencyMs = scanned.scanLatencyMs;
      synthesisLatencyMs = scanned.synthesisLatencyMs;
      if (scanned.profile) {
        profile = scanned.profile;
      } else {
        const synth = await synthesizeFromResult(fixture, result);
        profile = synth.profile;
        synthesisLatencyMs = synth.synthesisLatencyMs;
      }
    } else if (isLive) {
      const scanned = await liveScan(fixture, options);
      result = scanned.result;
      mapWasCalled = scanned.mapWasCalled;
      geminiModel = scanned.geminiModel;
      synthesisProvider = scanned.synthesisProvider;
      scanLatencyMs = scanned.scanLatencyMs;
      synthesisLatencyMs = scanned.synthesisLatencyMs;
      profile = scanned.profile;
    } else {
      result = emptyScanResult(fixture.website);
      profile = {
        description: null,
        offerings: [],
        audiences: [],
        category: null,
        location: null,
        businessModel: null,
        confidence: 0,
      };
    }

    let readinessReady = false;
    let readinessReasons: string[] = ["dry_run"];
    if (options.scanFn || isLive) {
      const { evaluateBusinessContentReadiness } = await import(
        "../content-readiness"
      );
      const readiness = evaluateBusinessContentReadiness({
        name: fixture.businessName,
        shortDescription: profile.description,
        targetAudience: profile.audiences?.join(" | ") ?? null,
        industry: profile.category,
        businessModel: profile.businessModel,
        offerings: profile.offerings,
        evidencePageCount: result.pagesProcessed,
        extractionConfidence:
          result.structuredExtraction?.extractionConfidence ?? null,
        profileConfidence: profile.confidence,
        hasSafeVisualRoute: true,
      });
      readinessReady = readiness.ready;
      readinessReasons = readiness.reasons;
    } else {
      // Dry run: no network; readiness stays closed.
      readinessReady = false;
      readinessReasons = ["dry_run_no_scan"];
    }

    const pagesScraped = result.pages.map((p) => p.finalUrl);
    const pagesMapped = result.selectedPageUrls ?? pagesScraped;
    const homepageOnly = pagesScraped.length <= 1;
    const secondaryPagesHelped =
      pagesScraped.length > 1
        ? Boolean(
            profile.offerings.length ||
              (profile.description && profile.description.length > 40),
          )
        : null;

    const credits = estimateFirecrawlCredits(
      operationsFromScan({
        pagesProcessed: result.pagesProcessed,
        mapWasCalled,
      }),
    );

    const profileUnderTest: ProfileUnderTest = {
      businessName: fixture.businessName,
      description: profile.description,
      mainOfferings: profile.offerings,
      targetAudience: profile.audiences?.join(" | ") ?? null,
      locationMarket: profile.location,
      businessModel: profile.businessModel ?? profile.category,
      confidence: profile.confidence,
      readinessReady,
      readinessReasons,
    };

    const autoScore = scoreProfileAgainstGroundTruth({
      profile: profileUnderTest,
      groundTruth: fixture.groundTruth,
    });

    return {
      fixtureId: fixture.id,
      businessName: fixture.businessName,
      website: fixture.website,
      category: fixture.category,
      detectedBusinessModel:
        profile.businessModel ??
        profile.category ??
        result.businessTypeHint ??
        null,
      generatedDescription: profile.description,
      mainOfferings: profile.offerings,
      targetAudience: profile.audiences?.join(" | ") ?? null,
      locationMarket: profile.location,
      confidence: profile.confidence,
      readinessReady,
      readinessReasons,
      previewGenerationAllowed: readinessReady,
      pagesMapped,
      pagesScraped,
      homepageOnly,
      secondaryPagesHelped,
      firecrawlCredits: credits,
      geminiModel,
      synthesisProvider,
      scanLatencyMs,
      synthesisLatencyMs,
      totalLatencyMs: scanLatencyMs + synthesisLatencyMs,
      unsupportedClaims: autoScore.unsupportedClaims,
      confirmedFactsAltered: false,
      confirmedFactsNotes:
        "Harness does not write to the database; CONFIRMED protection verified by unit tests + code path audit.",
      autoScore,
      humanReview: emptyHumanReview(),
      finalVerdict: autoScore.autoVerdict,
      error: null,
      warnings: result.warnings,
      ranLive: isLive,
      timestamp,
    };
  } catch (error) {
    return {
      fixtureId: fixture.id,
      businessName: fixture.businessName,
      website: fixture.website,
      category: fixture.category,
      detectedBusinessModel: null,
      generatedDescription: null,
      mainOfferings: [],
      targetAudience: null,
      locationMarket: null,
      confidence: null,
      readinessReady: false,
      readinessReasons: ["error"],
      previewGenerationAllowed: false,
      pagesMapped: [],
      pagesScraped: [],
      homepageOnly: true,
      secondaryPagesHelped: null,
      firecrawlCredits: estimateFirecrawlCredits([]),
      geminiModel: null,
      synthesisProvider: null,
      scanLatencyMs: null,
      synthesisLatencyMs: null,
      totalLatencyMs: null,
      unsupportedClaims: [],
      confirmedFactsAltered: false,
      confirmedFactsNotes: "n/a — case errored before persistence",
      autoScore: {
        sellsMatch: "no",
        offeringsMatch: "no",
        audienceInvented: "unclear",
        unsupportedClaims: [],
        forbiddenOfferingHits: [],
        readinessAlignedWithTruth: false,
        autoVerdict: "FAIL",
        autoReasons: ["case_error"],
        score0to100: 0,
      },
      humanReview: emptyHumanReview(),
      finalVerdict: "ERROR",
      error: error instanceof Error ? error.message : String(error),
      warnings: [],
      ranLive: isLive,
      timestamp,
    };
  }
}

export async function runValidationSuite(options: RunValidationOptions = {}) {
  const fixtures = selectFixtures(options.fixtureIds);
  const cases: ValidationCaseResult[] = [];

  for (const fixture of fixtures) {
    // Sequential to avoid Firecrawl rate limits / credit spikes.
    // eslint-disable-next-line no-await-in-loop
    const result = await runValidationCase(fixture, options);
    cases.push(result);
  }

  const mode = options.scanFn ? "mixed" : options.live ? "live" : "dry";
  const summary = buildSummaryReport({ cases, mode });
  return {
    summary,
    markdown: formatSummaryMarkdown(summary),
  };
}
