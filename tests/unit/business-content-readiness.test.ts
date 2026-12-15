import { describe, expect, it } from "vitest";
import {
  evaluateBusinessContentReadiness,
  evaluateTargetedResearchReadiness,
} from "@/lib/business-research/content-readiness";

describe("BusinessContentReadiness", () => {
  it("blocks generic Remitly-style profiles before preview generation", () => {
    const result = evaluateBusinessContentReadiness({
      name: "Remitly",
      shortDescription: "Remitly and its work",
      targetAudience: "the people you serve",
      industry: "Financial Services",
      offerings: ["Get paid from clients around the world"],
      evidencePageCount: 1,
    });
    expect(result.ready).toBe(false);
    expect(result.needsQuickCheck).toBe(true);
    expect(result.missing.length).toBeGreaterThan(0);
    expect(result.quickCheckFields.length).toBeGreaterThan(0);
  });

  it("blocks pure marketing fluff descriptions", () => {
    const result = evaluateBusinessContentReadiness({
      name: "Acme Co",
      shortDescription: "Helping people succeed",
      targetAudience: "small business owners",
      industry: "Consulting",
      offerings: ["Strategy workshops"],
      evidencePageCount: 2,
    });
    expect(result.ready).toBe(false);
    expect(result.checks.meaningful_description).toBe(false);
  });

  it("blocks generic audiences like customers / everyone", () => {
    const result = evaluateBusinessContentReadiness({
      name: "Treat Street",
      shortDescription:
        "Treat Street is a dessert shop known for waffles and crepes.",
      targetAudience: "customers",
      industry: "Restaurant",
      offerings: ["Waffles", "Crepes"],
      evidencePageCount: 3,
    });
    expect(result.ready).toBe(false);
    expect(result.checks.non_generic_audience).toBe(false);
    expect(result.quickCheckFields).toContain("audience");
  });

  it("allows a complete profile with clear offerings and audience", () => {
    const result = evaluateBusinessContentReadiness({
      name: "Treat Street",
      shortDescription:
        "Treat Street is a dessert shop known for waffles and crepes.",
      targetAudience: "local dessert fans",
      industry: "Restaurant",
      offerings: ["Waffles", "Crepes"],
      evidencePageCount: 4,
      profileConfidence: 0.8,
      extractionConfidence: 0.7,
      hasSafeVisualRoute: true,
    });
    expect(result.ready).toBe(true);
    expect(result.needsQuickCheck).toBe(false);
    expect(result.missing).toEqual([]);
    expect(result.confidence).toBeGreaterThanOrEqual(0.55);
  });

  it("requires classification when offerings are missing", () => {
    const result = evaluateBusinessContentReadiness({
      name: "Mystery Brand",
      shortDescription:
        "Mystery Brand builds specialised tools for industrial teams.",
      targetAudience: "plant managers",
      industry: null,
      businessType: null,
      offerings: [],
      evidencePageCount: 2,
    });
    expect(result.ready).toBe(false);
    expect(result.checks.clear_offering).toBe(false);
    expect(result.checks.business_classification).toBe(false);
  });

  it("requires a completed reusable multi-page pack for website previews", () => {
    const queued = evaluateTargetedResearchReadiness({
      status: "RUNNING",
      pagesProcessed: 4,
      safeCreativeEvidenceCount: 6,
      contentOpportunityCount: 4,
      offeringCount: 2,
    });
    expect(queued.ready).toBe(false);
    expect(queued.reasons).toContain("research_not_complete");

    const homepageOnly = evaluateTargetedResearchReadiness({
      status: "COMPLETED",
      pagesProcessed: 1,
      safeCreativeEvidenceCount: 1,
      contentOpportunityCount: 1,
      offeringCount: 1,
    });
    expect(homepageOnly.ready).toBe(false);
    expect(homepageOnly.reasons).toContain("research_not_multi_page");
  });

  it("allows conversion previews without storing a guessed audience", () => {
    const result = evaluateBusinessContentReadiness({
      name: "Treat Street",
      shortDescription:
        "Treat Street is a dessert shop known for waffles and crepes.",
      targetAudience: null,
      industry: "Restaurant",
      offerings: ["Waffles", "Crepes"],
      evidencePageCount: 4,
      researchStatus: "COMPLETED",
      safeCreativeEvidenceCount: 5,
      contentOpportunityCount: 3,
      requireCompletedTargetedResearch: true,
      requireAudience: false,
      profileConfirmed: true,
    });
    expect(result.ready).toBe(true);
    expect(result.checks.non_generic_audience).toBe(true);
    expect(result.checks.targeted_research_complete).toBe(true);
  });

  it("allows concise customer-confirmed descriptions when research and offerings are ready", () => {
    const result = evaluateBusinessContentReadiness({
      name: "Brandforge",
      shortDescription: "Marketing on auto-pilot",
      targetAudience: null,
      industry: "SaaS",
      offerings: ["Free website preview", "3-day trial"],
      evidencePageCount: 5,
      researchStatus: "COMPLETED",
      extractionConfidence: 0.67,
      requireCompletedTargetedResearch: true,
      requireAudience: false,
      profileConfirmed: true,
    });
    expect(result.ready).toBe(true);
    expect(result.missing).toEqual([]);
  });
});
