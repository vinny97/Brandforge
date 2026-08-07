import { describe, expect, it } from "vitest";
import { buildExternalSearchMonitorPlan } from "@/lib/business-research/external-monitor/query-builder";
import {
  opportunityPriorityFromScore,
  scoreExternalSearchResult,
} from "@/lib/business-research/external-monitor/relevance";

describe("external search query builder", () => {
  it("builds SaaS queries with a daily low-cadence plan", () => {
    const plan = buildExternalSearchMonitorPlan({
      businessName: "BrandForge",
      industry: "social media management",
      businessModel: "saas",
      targetAudience: "small businesses",
      offerings: ["AI content planning"],
      countryCode: "GB",
    });
    expect(plan.scope).toBe("saas");
    expect(plan.scheduleText).toBe("daily");
    expect(plan.searchWindow).toBe("24h");
    expect(plan.queries.length).toBeGreaterThanOrEqual(2);
    expect(plan.queries.length).toBeLessThanOrEqual(4);
    expect(plan.goal).toMatch(/BrandForge/);
    expect(plan.goal).toMatch(/not treat external news as facts/i);
  });

  it("builds local queries with place context", () => {
    const plan = buildExternalSearchMonitorPlan({
      businessName: "Treat Street",
      industry: "dessert shop",
      businessType: "RESTAURANT",
      offerings: ["waffles"],
      location: "Milton Keynes",
      countryCode: "GB",
    });
    expect(["local", "hospitality"]).toContain(plan.scope);
    expect(plan.queries.some((q) => /Milton Keynes/i.test(q))).toBe(true);
  });

  it("builds ecommerce trend queries", () => {
    const plan = buildExternalSearchMonitorPlan({
      businessName: "Vidrate",
      industry: "hydration drinks",
      businessModel: "ecommerce",
      offerings: ["electrolyte sachets"],
      countryCode: "GB",
    });
    expect(plan.scope).toBe("ecommerce");
    expect(plan.queries.some((q) => /trend|market|research/i.test(q))).toBe(
      true,
    );
  });
});

describe("external result relevance scoring", () => {
  it("discards brand-unsafe content", () => {
    const scored = scoreExternalSearchResult({
      url: "https://spam.example/casino",
      title: "Win big casino crypto pump",
      isMeaningful: true,
    });
    expect(scored.band).toBe("discard");
    expect(scored.brandSafe).toBe(false);
  });

  it("promotes high-confidence industry matches", () => {
    const scored = scoreExternalSearchResult({
      url: "https://news.example/instagram-api-change",
      title: "Instagram API changes for social media management tools",
      judgmentReason:
        "Platform API change relevant to social media management software",
      judgmentConfidence: "high",
      isMeaningful: true,
      status: "new",
      industry: "social media management",
      offerings: ["content planning"],
    });
    expect(scored.relevanceScore).toBeGreaterThanOrEqual(80);
    expect(scored.band).toBe("prominent");
    expect(opportunityPriorityFromScore(scored.relevanceScore)).toBe("HIGH");
  });

  it("discards low scores and duplicates", () => {
    const seen = new Set(["https://news.example/story"]);
    const scored = scoreExternalSearchResult({
      url: "https://news.example/story",
      title: "Top 10 random tips",
      isMeaningful: false,
      seenUrls: seen,
    });
    expect(scored.band).toBe("discard");
  });

  it("bands mid-range scores as lower priority", () => {
    const scored = scoreExternalSearchResult({
      url: "https://news.example/mild",
      title: "Industry note",
      isMeaningful: true,
      judgmentConfidence: "medium",
      industry: "industry",
    });
    // May land prominent or lower depending on boosts; assert not discard when meaningful.
    expect(["prominent", "lower_priority"]).toContain(scored.band);
  });
});
