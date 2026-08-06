import { describe, expect, it } from "vitest";
import { filterSearchResults } from "@/lib/creative-intelligence/discovery/filter";
import { looksLikeDirectoryOrListicle } from "@/lib/creative-intelligence/discovery/blocklist";
import { classifyCompetitorScope } from "@/lib/creative-intelligence/discovery/scope";
import { buildCompetitorSearchQueries } from "@/lib/creative-intelligence/discovery/query-builder";
import { extractProfileFromHomepageText } from "@/lib/creative-intelligence/discovery/homepage-extract";
import type { RankedCandidate } from "@/lib/creative-intelligence/discovery/types";

describe("competitor discovery filter", () => {
  it("removes own domain, directories, duplicates and marketplaces", () => {
    const { kept, filterReasons } = filterSearchResults({
      ownDomain: "treatstreet.co.uk",
      ownName: "Treat Street",
      hits: [
        {
          title: "Treat Street",
          description: "Our waffle shop",
          url: "https://www.treatstreet.co.uk/",
          position: 1,
        },
        {
          title: "Best desserts near Milton Keynes",
          description: "Top 10 list",
          url: "https://www.tripadvisor.com/Restaurants",
          position: 2,
        },
        {
          title: "Soft Scoop Desserts",
          description: "Waffles and ice cream in MK",
          url: "https://softscoopdesserts.co.uk/",
          position: 3,
        },
        {
          title: "Soft Scoop Desserts again",
          description: "Duplicate domain",
          url: "https://www.softscoopdesserts.co.uk/menu",
          position: 4,
        },
        {
          title: "Just Eat MK",
          description: "Order food",
          url: "https://www.just-eat.co.uk/area/milton-keynes",
          position: 5,
        },
        {
          title: "Waffle House MK",
          description: "Independent waffle shop",
          url: "https://wafflehousemk.co.uk",
          position: 6,
        },
        {
          title: "Checkatrade plumbers",
          description: "Directory",
          url: "https://www.checkatrade.com/Search",
          position: 7,
        },
        {
          title: "Facebook group",
          description: "Local foodies",
          url: "https://www.facebook.com/groups/mkfood",
          position: 8,
        },
      ],
    });

    expect(kept.map((item) => item.domain)).toEqual([
      "softscoopdesserts.co.uk",
      "wafflehousemk.co.uk",
    ]);
    expect(filterReasons.own_domain).toBe(1);
    expect(
      (filterReasons.blocked_domain ?? 0) + (filterReasons.blocked_url ?? 0),
    ).toBeGreaterThan(0);
    expect(filterReasons.duplicate_domain).toBe(1);
  });

  it("detects directory and listicle language", () => {
    expect(
      looksLikeDirectoryOrListicle({
        title: "Top 10 hair salons in Manchester",
        description: "Best list near me",
        url: "https://example.com/best-salons",
      }),
    ).toBe(true);
  });
});

describe("competitor scope and queries by business type", () => {
  it("dessert shop in Milton Keynes → LOCAL with city", () => {
    const input = {
      businessName: "Treat Street",
      industry: "Dessert restaurant",
      businessType: "RESTAURANT",
      location: "Milton Keynes",
      countryCode: "GB",
      offerings: ["waffles"],
    };
    expect(classifyCompetitorScope(input)).toBe("LOCAL");
    const queries = buildCompetitorSearchQueries(input);
    expect(queries.queries.some((q) => /Milton Keynes/i.test(q))).toBe(true);
    expect(queries.location).toBe("Milton Keynes");
  });

  it("plumber in Birmingham → LOCAL", () => {
    const queries = buildCompetitorSearchQueries({
      businessName: "MK Pipeworks",
      industry: "Plumbing",
      businessType: "TRADE",
      offerings: ["emergency plumbing"],
      location: "Birmingham",
      countryCode: "GB",
    });
    expect(queries.scope).toBe("LOCAL");
    expect(queries.queries.some((q) => /Birmingham/i.test(q))).toBe(true);
    expect(queries.location).toBe("Birmingham");
  });

  it("hair salon in Manchester → LOCAL", () => {
    const queries = buildCompetitorSearchQueries({
      businessName: "Cut & Colour",
      industry: "Hair salon",
      offerings: ["balayage", "cuts"],
      location: "Manchester",
      countryCode: "GB",
    });
    expect(queries.scope).toBe("LOCAL");
    expect(queries.queries.some((q) => /Manchester/i.test(q))).toBe(true);
  });

  it("UK ecommerce skincare brand → ECOMMERCE without nearby", () => {
    const queries = buildCompetitorSearchQueries({
      businessName: "Glow Lab",
      businessModel: "ecommerce",
      offerings: ["skincare"],
      countryCode: "GB",
      location: "London",
    });
    expect(queries.scope).toBe("ECOMMERCE");
    expect(queries.location).toBeUndefined();
    expect(queries.queries.every((q) => !/near London/i.test(q))).toBe(true);
    expect(queries.queries.some((q) => /online|ecommerce/i.test(q))).toBe(true);
  });

  it("SaaS social media tool → SAAS without nearby", () => {
    const queries = buildCompetitorSearchQueries({
      businessName: "BrandForge",
      industry: "social media automation",
      businessModel: "saas",
      targetAudience: "small businesses",
      countryCode: "GB",
      location: "London",
    });
    expect(queries.scope).toBe("SAAS");
    expect(queries.location).toBeUndefined();
    expect(queries.queries.every((q) => !/near London/i.test(q))).toBe(true);
    expect(queries.queries.some((q) => /software|SaaS|platform/i.test(q))).toBe(
      true,
    );
  });

  it("accounting firm in London → LOCAL", () => {
    const queries = buildCompetitorSearchQueries({
      businessName: "Ledger & Co",
      industry: "Accounting firm",
      offerings: ["bookkeeping", "tax"],
      location: "London",
      countryCode: "GB",
    });
    expect(queries.scope).toBe("LOCAL");
    expect(queries.queries.some((q) => /London/i.test(q))).toBe(true);
  });

  it("marketing agency for SaaS → REGIONAL or NATIONAL without forced nearby for pure online", () => {
    const withCity = buildCompetitorSearchQueries({
      businessName: "Launch Lane",
      industry: "marketing agency",
      offerings: ["B2B marketing"],
      targetAudience: "SaaS startups",
      location: "Manchester",
      countryCode: "GB",
    });
    expect(["REGIONAL", "NATIONAL"]).toContain(withCity.scope);
    expect(withCity.queries.some((q) => /agency|marketing/i.test(q))).toBe(
      true,
    );

    const national = buildCompetitorSearchQueries({
      businessName: "Launch Lane",
      industry: "marketing agency",
      targetAudience: "SaaS startups",
      countryCode: "GB",
    });
    expect(national.scope).toBe("NATIONAL");
    expect(national.location).toBeUndefined();
    expect(national.queries.some((q) => /SaaS startups/i.test(q))).toBe(true);
  });

  it("online fitness coaching → ONLINE without nearby", () => {
    const queries = buildCompetitorSearchQueries({
      businessName: "Remote Fit",
      industry: "online fitness coaching",
      offerings: ["personal training plans"],
      countryCode: "GB",
      location: "Leeds",
    });
    expect(queries.scope).toBe("ONLINE");
    expect(queries.location).toBeUndefined();
    expect(queries.queries.every((q) => !/near Leeds/i.test(q))).toBe(true);
  });

  it("restaurant chain with location still LOCAL when hospitality cues present", () => {
    const scope = classifyCompetitorScope({
      businessName: "Nando's style peer",
      industry: "Restaurant chain",
      businessType: "RESTAURANT",
      location: "Birmingham",
      countryCode: "GB",
    });
    expect(scope).toBe("LOCAL");
  });

  it("independent café → LOCAL", () => {
    const queries = buildCompetitorSearchQueries({
      businessName: "Bean & Leaf",
      industry: "Independent café",
      offerings: ["coffee", "pastries"],
      location: "Brighton",
      countryCode: "GB",
    });
    expect(queries.scope).toBe("LOCAL");
    expect(queries.queries.some((q) => /Brighton/i.test(q))).toBe(true);
  });

  it("includes broader product-only query without city as last resort", () => {
    const queries = buildCompetitorSearchQueries({
      businessName: "Treat Street",
      offerings: ["waffles"],
      location: "Milton Keynes",
      region: "Buckinghamshire",
      countryCode: "GB",
      businessType: "RESTAURANT",
    });
    expect(queries.queries.some((q) => /Buckinghamshire/i.test(q))).toBe(true);
    expect(queries.queries.at(-1)).toMatch(/waffles\s+GB/i);
  });
});

describe("homepage scrape extraction helpers", () => {
  it("extracts description, location and offerings from homepage text", () => {
    const profile = extractProfileFromHomepageText({
      title: "Soft Scoop Desserts | Milton Keynes",
      description: "Family waffle and ice cream shop based in Milton Keynes.",
      markdown: `
# Soft Scoop Desserts
We offer Belgian waffles, soft serve and milkshakes.
## Menu
## About
`,
    });
    expect(profile.shortDescription).toMatch(/waffle|ice cream/i);
    expect(profile.locationText).toMatch(/Milton Keynes/i);
    expect(profile.offerings?.some((item) => /waffle/i.test(item))).toBe(true);
  });
});

describe("AI ranking contract (no invented competitors)", () => {
  it("only keeps ranking rows that match supplied candidate URLs", () => {
    // Mirrors ranker.ts discard of invented URLs without calling the LLM.
    const supplied = new Map([
      [
        "https://softscoopdesserts.co.uk/",
        {
          title: "Soft Scoop",
          description: "Desserts",
          url: "https://softscoopdesserts.co.uk/",
          position: 1,
          domain: "softscoopdesserts.co.uk",
        },
      ],
    ]);
    const modelRows = [
      {
        url: "https://softscoopdesserts.co.uk/",
        is_competitor: true,
        competitor_type: "DIRECT_LOCAL" as const,
        relevance_score: 0.9,
        reason: "Same city dessert peer",
        same_location: true,
        same_customer: true,
        same_product_or_service: true,
        confidence: 0.85,
      },
      {
        url: "https://invented-rival.example/",
        is_competitor: true,
        competitor_type: "DIRECT_LOCAL" as const,
        relevance_score: 0.95,
        reason: "Invented",
        same_location: true,
        same_customer: true,
        same_product_or_service: true,
        confidence: 0.9,
      },
    ];

    const ranked: RankedCandidate[] = [];
    for (const row of modelRows) {
      const source = supplied.get(row.url);
      if (!source) continue;
      if (!row.is_competitor) continue;
      if ((row.competitor_type as string) === "NOT_RELEVANT") continue;
      if (row.relevance_score < 0.55) continue;
      ranked.push({ ...source, ...row });
    }

    expect(ranked).toHaveLength(1);
    expect(ranked[0]?.domain).toBe("softscoopdesserts.co.uk");
    expect(ranked.every((item) => supplied.has(item.url))).toBe(true);
  });
});
