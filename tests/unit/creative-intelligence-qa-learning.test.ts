import { describe, expect, it } from "vitest";

import {
  approvalHistoryScore,
  performanceHistoryScore,
  productServiceFitScore,
} from "@/lib/creative-intelligence/learning";
import {
  extractMetaPageId,
  isMetaAdLibraryUrl,
} from "@/lib/creative-intelligence/meta-page";
import {
  assessCopyOriginality,
  assessFactualClaims,
  assessVisualStructureSimilarity,
  combineCreativeQa,
  phraseReuse,
} from "@/lib/creative-intelligence/qa";
import {
  parseCreativePatternPreferences,
  withPreferredPattern,
} from "@/lib/creative-intelligence/preferences";

describe("creative originality QA", () => {
  it("fails when distinctive multi-word phrases are reused", () => {
    const source =
      "Three reasons your creator campaigns keep stalling every quarter";
    const generated =
      "Three reasons your creator campaigns keep stalling every quarter for ecommerce teams";
    const reuse = phraseReuse(generated, source, 5);
    expect(reuse.score).toBeGreaterThan(0);
    expect(reuse.phrases.length).toBeGreaterThan(0);

    const originality = assessCopyOriginality({
      generatedCopy: generated,
      generatedHeadline: "Three reasons your creator campaigns keep stalling",
      sources: [{ id: "s1", headline: source, bodyText: source }],
    });
    const qa = combineCreativeQa({
      originality,
      factual: assessFactualClaims({ generatedCopy: generated }),
    });
    expect(qa.result).toBe("FAIL");
    expect(qa.passed).toBe(false);
  });

  it("passes original brand-specific copy", () => {
    const originality = assessCopyOriginality({
      generatedCopy:
        "Influocial puts creator briefs, approvals and assets into one campaign workspace.",
      generatedHeadline: "Stop chasing campaign files across DMs",
      sources: [
        {
          id: "s1",
          headline: "Save 40% on enterprise cloud storage this weekend only",
          bodyText: "Limited cloud storage offer for enterprise buyers.",
        },
      ],
    });
    const factual = assessFactualClaims({
      generatedCopy:
        "Influocial puts creator briefs, approvals and assets into one campaign workspace.",
      offerings: ["Influocial", "campaign workspace"],
    });
    const qa = combineCreativeQa({ originality, factual });
    expect(qa.result).toBe("PASS");
    expect(qa.passed).toBe(true);
  });

  it("flags unsupported prices and statistics", () => {
    const factual = assessFactualClaims({
      generatedCopy: "Cut campaign costs by 47% and start from only £19/month.",
      approvedProofAvailable: false,
    });
    expect(factual.unsupportedClaims.length).toBeGreaterThanOrEqual(2);
    const qa = combineCreativeQa({
      originality: assessCopyOriginality({
        generatedCopy: "Cut campaign costs by 47% and start from only £19/month.",
        sources: [],
      }),
      factual,
    });
    expect(qa.result).toBe("FAIL");
  });
});

describe("pattern learning scores", () => {
  it("keeps approval history neutral until three outcomes exist", () => {
    expect(approvalHistoryScore(["APPROVED", "REJECTED"]).score).toBe(70);
    expect(approvalHistoryScore(["APPROVED", "APPROVED", "APPROVED"]).score).toBeGreaterThan(
      70,
    );
    expect(
      approvalHistoryScore(["REJECTED", "REJECTED", "REJECTED"]).score,
    ).toBeLessThan(70);
  });

  it("scores product and service fit from offerings", () => {
    expect(
      productServiceFitScore({
        offerings: ["plumbing repairs", "boiler service"],
        patternBusinessTypes: ["local service", "plumbing"],
        patternUseCases: [],
        brandIndustry: "Plumbing",
      }),
    ).toBeGreaterThanOrEqual(80);
  });

  it("keeps performance history neutral until three outcomes exist", () => {
    expect(
      performanceHistoryScore(["OUTPERFORMED", "ON_TARGET"]).score,
    ).toBe(70);
    expect(
      performanceHistoryScore([
        "OUTPERFORMED",
        "OUTPERFORMED",
        "OUTPERFORMED",
      ]).score,
    ).toBeGreaterThan(70);
  });

  it("stores preferred patterns for Autopilot ranking", () => {
    const preferred = withPreferredPattern(
      parseCreativePatternPreferences({}),
      "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
    );
    expect(preferred.preferredPatternIds).toContain(
      "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
    );
  });
});

describe("visual structure originality", () => {
  it("scores high overlap when layout signals match source structures", () => {
    const visual = assessVisualStructureSimilarity({
      generatedSignals: ["hook slide", "step-by-step carousel", "cta panel"],
      sourceStructures: [
        ["hook slide", "step-by-step carousel", "cta panel", "proof strip"],
      ],
    });
    expect(visual.visualSimilarityScore).toBeGreaterThan(0.5);
  });

  it("fails QA when visual structure is near-identical", () => {
    const originality = assessCopyOriginality({
      generatedCopy: "An original brand-specific education post for teams.",
      sources: [],
    });
    const factual = assessFactualClaims({
      generatedCopy: "An original brand-specific education post for teams.",
    });
    const visual = assessVisualStructureSimilarity({
      generatedSignals: ["hook", "grid", "cta"],
      sourceStructures: [["hook", "grid", "cta"]],
    });
    const qa = combineCreativeQa({ originality, factual, visual });
    expect(qa.result).toBe("FAIL");
  });
});

describe("Meta page resolution", () => {
  it("extracts page ids from Ad Library and profile URLs", () => {
    expect(
      extractMetaPageId({
        libraryUrl:
          "https://www.facebook.com/ads/library/?active_status=all&view_all_page_id=123456789012345",
      }),
    ).toBe("123456789012345");
    expect(
      extractMetaPageId({
        pageUrl: "https://www.facebook.com/profile.php?id=987654321098765",
      }),
    ).toBe("987654321098765");
    expect(
      extractMetaPageId({
        pageId: "5555555555",
      }),
    ).toBe("5555555555");
  });

  it("recognises Meta Ad Library URLs", () => {
    expect(
      isMetaAdLibraryUrl(
        "https://www.facebook.com/ads/library/?q=example&country=GB",
      ),
    ).toBe(true);
    expect(isMetaAdLibraryUrl("https://example.com")).toBe(false);
  });
});
