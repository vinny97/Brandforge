import { describe, expect, it } from "vitest";
import {
  buildSpecialisedIntelligence,
  extractEcommerceProductsFromPage,
  extractLocalServiceIntelligenceFromPages,
  extractSaasIntelligenceFromPages,
  mergeEcommerceFirecrawlJson,
  pickSpecialisedJsonPageUrls,
  specialisedKindFromBusinessType,
  specialisedSchemaKindFor,
} from "@/lib/business-research/specialised-extraction";
import { firecrawlSpecialisedJsonFormat } from "@/lib/business-research/specialised-extraction-schemas";

describe("specialised extraction kinds", () => {
  it("maps business type hints to specialised paths", () => {
    expect(specialisedKindFromBusinessType("saas")).toBe("saas");
    expect(specialisedKindFromBusinessType("ecommerce")).toBe("ecommerce");
    expect(specialisedKindFromBusinessType("beauty")).toBe("local_service");
    expect(specialisedKindFromBusinessType("hospitality")).toBe("hospitality");
    expect(specialisedSchemaKindFor("saas")).toBe("saas");
    expect(specialisedSchemaKindFor("ecommerce")).toBe("ecommerce");
    expect(specialisedSchemaKindFor("general")).toBeNull();
  });

  it("picks high-value specialised pages and skips homepage", () => {
    const urls = pickSpecialisedJsonPageUrls({
      kind: "saas",
      pageUrls: [
        "https://acme.io/",
        "https://acme.io/features",
        "https://acme.io/pricing",
        "https://acme.io/blog/hello",
      ],
      limit: 2,
    });
    expect(urls).toContain("https://acme.io/features");
    expect(urls).toContain("https://acme.io/pricing");
    expect(urls).not.toContain("https://acme.io/");
  });

  it("builds firecrawl specialised json format payloads", () => {
    expect(firecrawlSpecialisedJsonFormat("ecommerce").type).toBe("json");
    expect(firecrawlSpecialisedJsonFormat("saas").prompt).toMatch(/saas/i);
    expect(firecrawlSpecialisedJsonFormat("local_service").schema).toBeTruthy();
  });
});

describe("ecommerce specialised extraction", () => {
  it("extracts product names with prices from markdown", () => {
    const products = extractEcommerceProductsFromPage({
      url: "https://shop.example/products/mango",
      pageType: "product",
      title: "Mango Sachets",
      markdown: `
# Mango & Passionfruit
£12.00

Stay hydrated with electrolytes.

## Ingredients
Water, natural flavour, vitamins

### Products
- Raspberry Lemonade
`,
    });
    expect(products.some((item) => /mango/i.test(item.name))).toBe(true);
    const mango = products.find((item) => /mango/i.test(item.name));
    expect(mango?.price).toMatch(/12/);
    expect(mango?.currency).toBe("GBP");
  });

  it("merges Firecrawl ecommerce JSON into product entities", () => {
    const products = mergeEcommerceFirecrawlJson(
      {
        products: [
          {
            name: "Hydration Box",
            price: "£24",
            currency: "GBP",
            sku: "HYD-01",
            features: ["12 sachets"],
            benefits: ["On the go"],
            collection: "Bestsellers",
          },
        ],
      },
      "https://shop.example/collections/bestsellers",
    );
    expect(products).toHaveLength(1);
    expect(products[0]).toMatchObject({
      name: "Hydration Box",
      price: "£24",
      sku: "HYD-01",
      collection: "Bestsellers",
      confidence: 0.78,
    });
  });
});

describe("saas specialised extraction", () => {
  it("extracts features, pricing plans and integrations", () => {
    const saas = extractSaasIntelligenceFromPages([
      {
        finalUrl: "https://acme.io/features",
        pageType: "service",
        title: "Acme Features",
        markdown: `
# Features
- Campaign calendar
- Brand-safe AI copy

Integrates with Instagram, TikTok and Slack.
Built for lean marketing teams so you can ship weekly content.
`,
      },
      {
        finalUrl: "https://acme.io/pricing",
        pageType: "other",
        title: "Pricing",
        markdown: `
# Pricing
## Starter
£19 / month
## Pro
£49 / month
SOC 2 and GDPR ready.
`,
      },
    ]);
    expect(saas.features.length).toBeGreaterThan(0);
    expect(saas.pricingPlans.some((plan) => /starter/i.test(plan.name))).toBe(
      true,
    );
    expect(saas.integrations.join(" ")).toMatch(/instagram|tiktok|slack/i);
    expect(saas.securityClaims.join(" ")).toMatch(/soc|gdpr/i);
    expect(saas.jobToBeDone).toBeTruthy();
  });
});

describe("local service specialised extraction", () => {
  it("extracts services, areas, hours and booking links", () => {
    const local = extractLocalServiceIntelligenceFromPages([
      {
        finalUrl: "https://salon.example/services",
        pageType: "service",
        title: "Services",
        links: [{ url: "https://fresha.com/book/salon", label: "Book" }],
        markdown: `
# Our services
## Cut and blow dry
From £35

## Colour treatment
£80

Serving Milton Keynes and Bletchley.
Open hours: Mon-Fri 9:00am - 6:00pm
Before & after gallery available.
`,
      },
    ]);
    expect(local.services.length).toBeGreaterThan(0);
    expect(local.serviceAreas.join(" ")).toMatch(/milton keynes|bletchley/i);
    expect(local.bookingLinks.some((url) => /fresha/i.test(url))).toBe(true);
    expect(local.hasBeforeAfterEvidence).toBe(true);
  });
});

describe("buildSpecialisedIntelligence", () => {
  it("builds ecommerce pack with summary counts", () => {
    const pack = buildSpecialisedIntelligence({
      businessTypeHint: "ecommerce",
      pages: [
        {
          finalUrl: "https://shop.example/products/box",
          pageType: "product",
          title: "Hydration Box",
          links: [],
          markdown: "# Hydration Box\n£24.00\nElectrolyte sachets.",
        },
      ],
    });
    expect(pack.kind).toBe("ecommerce");
    expect(pack.summary.productCount).toBeGreaterThan(0);
    expect(pack.ecommerce?.products.length).toBeGreaterThan(0);
  });

  it("builds saas pack from multi-page evidence", () => {
    const pack = buildSpecialisedIntelligence({
      businessTypeHint: "saas",
      pages: [
        {
          finalUrl: "https://acme.io/features",
          pageType: "service",
          title: "Features",
          links: [],
          markdown: "# Features\n- Unlimited workspaces\nIntegrates with Slack.",
        },
        {
          finalUrl: "https://acme.io/pricing",
          pageType: "other",
          title: "Pricing",
          links: [],
          markdown: "## Growth\n£99 / month",
        },
      ],
    });
    expect(pack.kind).toBe("saas");
    expect(pack.saas).toBeTruthy();
    expect(pack.summary.featureCount + pack.summary.pricingPlanCount).toBeGreaterThan(
      0,
    );
  });
});
