import { describe, expect, it } from "vitest";
import { filterSearchResults } from "@/lib/creative-intelligence/discovery/filter";
import { classifyCompetitorScope } from "@/lib/creative-intelligence/discovery/scope";
import { buildCompetitorSearchQueries } from "@/lib/creative-intelligence/discovery/query-builder";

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
});

describe("competitor scope and queries", () => {
  it("classifies local restaurants as LOCAL and includes near city", () => {
    const scope = classifyCompetitorScope({
      businessName: "Treat Street",
      industry: "Dessert restaurant",
      businessType: "RESTAURANT",
      location: "Milton Keynes",
      countryCode: "GB",
      offerings: ["waffles"],
    });
    expect(scope).toBe("LOCAL");
    const queries = buildCompetitorSearchQueries({
      businessName: "Treat Street",
      industry: "Dessert restaurant",
      businessType: "RESTAURANT",
      location: "Milton Keynes",
      countryCode: "GB",
      offerings: ["waffles"],
    });
    expect(queries.queries.some((q) => /Milton Keynes/i.test(q))).toBe(true);
    expect(queries.location).toBe("Milton Keynes");
  });

  it("classifies SaaS without forcing nearby", () => {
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

  it("classifies ecommerce for online product brands", () => {
    const queries = buildCompetitorSearchQueries({
      businessName: "Paw Luxe",
      businessModel: "ecommerce",
      offerings: ["premium dog accessories"],
      countryCode: "GB",
    });
    expect(queries.scope).toBe("ECOMMERCE");
    expect(queries.queries.some((q) => /online|ecommerce/i.test(q))).toBe(true);
  });
});
