import { describe, expect, it } from "vitest";
import {
  deterministicBusinessDescription,
  isBrandReadyForContentPreview,
  meaningfulOfferingCandidates,
  parseAudienceTags,
  proposeAudienceCandidates,
  serializeAudienceTags,
  sourceBusinessDescription,
  validateBusinessDescription,
} from "@/lib/business-research/synthesis";

describe("business description synthesis", () => {
  it("rejects provenance boilerplate at the data boundary", () => {
    expect(
      validateBusinessDescription({
        description:
          "Public information collected from Treat Street UK's website.",
        hasOfferingEvidence: true,
      }),
    ).toMatchObject({
      valid: false,
      code: "BUSINESS_DESCRIPTION_BOILERPLATE",
    });
  });

  it("requires evidence of an offering instead of inventing a profile", () => {
    expect(
      validateBusinessDescription({
        description: "Treat Street UK is a local dessert business.",
        hasOfferingEvidence: false,
      }),
    ).toMatchObject({
      valid: false,
      code: "BUSINESS_DESCRIPTION_MISSING_OFFERING",
    });
  });

  it("builds an evidence-only fallback when products are known", () => {
    const description = deterministicBusinessDescription({
      name: "Treat Street UK",
      category: "Dessert",
      products: ["Waffles", "Crepes", "Milkshakes"],
      services: [],
    });
    expect(description).toBe(
      "Treat Street UK is a dessert known for waffles, crepes, and milkshakes.",
    );
    expect(
      validateBusinessDescription({
        description,
        hasOfferingEvidence: true,
      }).valid,
    ).toBe(true);
  });

  it("uses the canonical homepage title when explicit offerings are unavailable", () => {
    const description = deterministicBusinessDescription({
      name: "Blacklock",
      category: "Restaurant",
      products: [],
      services: [],
      sourceTitle:
        "Blacklock | Steak and Chophouse in London, Manchester and Birmingham",
    });
    expect(description).toBe(
      "Blacklock is a restaurant focused on steak and chophouse in London, Manchester and Birmingham.",
    );
    expect(
      validateBusinessDescription({
        description,
        hasOfferingEvidence: true,
      }).valid,
    ).toBe(true);
  });

  it("prefers a canonical homepage description over disconnected feature labels", () => {
    const description = deterministicBusinessDescription({
      name: "Influocial",
      category: "SaaS",
      products: ["Improved onboarding", "ROI reporting - Secure"],
      services: ["focused briefs"],
      sourceDescription:
        "Influocial helps e-commerce brands launch creator campaigns, get campaign-matched creator suggestions, manage proposals, and turn approved content into ad-ready assets without spreadsheets. Learn more about the platform.",
    });
    expect(description).toBe(
      "Influocial helps e-commerce brands launch creator campaigns, get campaign-matched creator suggestions, manage proposals, and turn approved content into ad-ready assets without spreadsheets.",
    );
  });

  it("removes navigation, template, and malformed feature fragments", () => {
    expect(
      meaningfulOfferingCandidates([
        "Campaign creation",
        "Creator management",
        "Improved onboarding",
        "client management - Marketing attribution",
        "ROI reporting - Secure",
        "Get started ## Build a complete website using the assistance {=$span-text}",
        "creatively",
        "Shopping Cart",
        "Page",
        "£4.50",
        "Banoffee waffle",
      ]),
    ).toEqual(["Campaign creation", "Creator management", "Banoffee waffle"]);
    expect(
      sourceBusinessDescription("Start your free trial and learn more"),
    ).toBeNull();
    expect(
      validateBusinessDescription({
        description:
          "Influocial is a SaaS business offering focused briefs, Improved onboarding, client management - Marketing attribution, ROI reporting - Secure.",
        hasOfferingEvidence: true,
      }),
    ).toMatchObject({
      valid: false,
      code: "BUSINESS_DESCRIPTION_BOILERPLATE",
    });
  });

  it("rejects scraped Treat Street style listings with cart and price junk", () => {
    expect(
      validateBusinessDescription({
        description:
          "Treat Street is a Restaurant business offering Shopping Cart, Page, Banoffee waffle, £4.50.",
        hasOfferingEvidence: true,
      }),
    ).toMatchObject({
      valid: false,
      code: "BUSINESS_DESCRIPTION_BOILERPLATE",
    });

    const description = deterministicBusinessDescription({
      name: "Treat Street",
      category: "Restaurant",
      products: ["Shopping Cart", "Page", "Banoffee waffle", "£4.50"],
      services: [],
    });
    expect(description).toBe(
      "Treat Street is a restaurant known for banoffee waffle.",
    );
    expect(
      validateBusinessDescription({
        description,
        hasOfferingEvidence: true,
      }).valid,
    ).toBe(true);
  });

  it("rejects self-referential descriptions and does not derive them from a title", () => {
    expect(
      validateBusinessDescription({
        description: "Treat Street is a restaurant focused on Treat Street.",
        hasOfferingEvidence: true,
      }).valid,
    ).toBe(false);

    expect(
      deterministicBusinessDescription({
        name: "Treat Street",
        category: "Restaurant",
        products: [],
        services: [],
        sourceTitle: "Treat Street",
      }),
    ).toBeNull();
  });

  it("normalizes em dashes out of source copy", () => {
    const description = sourceBusinessDescription(
      "Treat Street serves fresh waffles and crepes — made to order in the heart of town. Visit us today.",
    );
    expect(description).toBe(
      "Treat Street serves fresh waffles and crepes, made to order in the heart of town.",
    );
    expect(description).not.toMatch(/[–—]/);
  });

  it("filters blog titles and DTC content-marketing junk from offerings", () => {
    expect(
      meaningfulOfferingCandidates([
        "International money transfer",
        "Get paid from clients around the world",
        "See what our customers are saying",
        "Why You Need to Change Your Address on Your Green Card",
        "Remitly vs. Wise: USD to INR Exchange Rate vs. Fee",
        "Get help with sending money from the United States to United Arab Emirates",
        "How to send money faster",
      ]),
    ).toEqual(["International money transfer"]);
  });

  it("blocks empty Remitly-style profiles from content preview readiness", () => {
    expect(
      isBrandReadyForContentPreview({
        name: "Remitly",
        shortDescription: null,
        targetAudience: null,
        industry: "Financial Services",
        offerings: [
          "Get paid from clients around the world",
          "Why You Need to Change Your Address on Your Green Card",
        ],
      }).ready,
    ).toBe(false);

    expect(
      isBrandReadyForContentPreview({
        name: "Treat Street",
        shortDescription:
          "Treat Street is a dessert shop known for waffles and crepes.",
        targetAudience: "local dessert fans",
        industry: "Restaurant",
        offerings: ["Waffles", "Crepes"],
      }).ready,
    ).toBe(true);
  });

  it("rejects generic marketing fluff as business descriptions", () => {
    for (const description of [
      "Helping people succeed",
      "A business providing innovative solutions",
      "Remitly and its work",
    ]) {
      expect(
        validateBusinessDescription({
          description,
          hasOfferingEvidence: true,
        }).valid,
      ).toBe(false);
    }
  });

  it("returns null when only navigation labels are available", () => {
    expect(
      deterministicBusinessDescription({
        name: "Treat Street",
        category: "Restaurant",
        products: ["Shopping Cart", "Page", "£4.50"],
        services: [],
      }),
    ).toBeNull();
  });

  it("filters URL fragments and lifestyle slogans (Vidrate-style junk)", () => {
    expect(
      meaningfulOfferingCandidates([
        "www",
        "WWW",
        "www.example.com",
        "Stay Hydrated",
        "On The Go",
        "Mouth watering flavours",
        "Shopping Cart",
        "Mango & Passionfruit",
        "Raspberry Lemonade",
      ]),
    ).toEqual(["Mango & Passionfruit", "Raspberry Lemonade"]);
  });

  it("does not build a description from slogans and host junk alone", () => {
    const description = deterministicBusinessDescription({
      name: "Vidrate",
      category: "Beverage",
      products: [
        "www",
        "Stay Hydrated",
        "On The Go",
        "Mouth watering flavours",
      ],
      services: [],
      sourceDescription:
        "Vidrate makes convenient flavoured hydration drinks for busy people on the go. Shop the range today.",
    });
    expect(description).toMatch(/Vidrate/i);
    expect(description).not.toMatch(/www|Stay Hydrated|Mouth watering/i);
    expect(
      validateBusinessDescription({
        description,
        hasOfferingEvidence: true,
      }).valid,
    ).toBe(true);
  });

  it("proposes and serializes audience tags for beverage brands", () => {
    const tags = proposeAudienceCandidates({
      category: "Beverage",
      products: ["Mango & Passionfruit"],
      services: [],
      sourceTexts: [
        "Built for people who want convenient flavoured drinks on the go.",
      ],
    });
    expect(tags.length).toBeGreaterThan(0);
    expect(tags.some((tag) => /drink|on-the-go|convenient/i.test(tag))).toBe(
      true,
    );
    const stored = serializeAudienceTags(tags);
    expect(stored).toContain("|");
    expect(parseAudienceTags(stored).length).toBeGreaterThan(0);
  });

  it("rejects cafe section chrome as offerings and broken known-for copy", () => {
    expect(
      meaningfulOfferingCandidates([
        "from the café",
        "from the kitchen",
        "Welcome to Hide & Seek Café Bar",
        "Flat white",
        "Sourdough toast",
      ]),
    ).toEqual(["Flat white", "Sourdough toast"]);

    // Must never emit: "…coffee shop known for from the café, from the kitchen…"
    expect(
      deterministicBusinessDescription({
        name: "Hide and Seek Cafe Bar",
        category: "Coffee Shop",
        products: [
          "from the café",
          "from the kitchen",
          "Welcome to Hide & Seek Café Bar",
        ],
        services: [],
      }),
    ).toBeNull();

    expect(
      validateBusinessDescription({
        description:
          "Hide and Seek Cafe Bar is a coffee shop known for from the café, from the kitchen, and welcome to hide & seek café bar.",
        hasOfferingEvidence: true,
      }).valid,
    ).toBe(false);

    expect(
      validateBusinessDescription({
        description:
          "Hide and Seek Cafe Bar is a coffee shop known in Milton Keynes",
        hasOfferingEvidence: true,
      }).valid,
    ).toBe(false);

    const good = deterministicBusinessDescription({
      name: "Hide and Seek Cafe Bar",
      category: "Coffee Shop",
      products: ["Flat whites", "Brunch plates", "House pastries"],
      services: [],
    });
    expect(good).toBe(
      "Hide and Seek Cafe Bar is a coffee shop known for flat whites, brunch plates, and house pastries.",
    );
  });
});

describe("hospitality menu extraction", () => {
  it("extracts real menu items and ranks coffee first", async () => {
    const { extractMenuItemsFromMarkdown } =
      await import("@/lib/business-research/structured-extraction");
    const { rankHospitalityOfferings } =
      await import("@/lib/business-research/extraction");

    const markdown = `
## The Menu
### From the Café
At our coffee shop Milton Keynes, we serve coffee.
#### Flat White
3.8
#### Latté
3.9
#### Cappuccino
3.8
### From the Kitchen
#### Freshly Baked Croissant
2.4
#### Home-Made Glazed Cinnamon Roll
4.5
### Welcome to Hide & Seek CAFÉ bar
Not a product.
`;

    const items = extractMenuItemsFromMarkdown(markdown);
    expect(items).toContain("Flat White");
    expect(items).toContain("Freshly Baked Croissant");
    expect(items).not.toContain("From the Café");
    expect(items).not.toContain("From the Kitchen");
    expect(items.some((item) => /welcome/i.test(item))).toBe(false);

    const ranked = rankHospitalityOfferings([
      "Freshly Baked Croissant",
      "Flat White",
      "Found It Espresso Martini",
    ]);
    expect(ranked[0]).toMatch(/flat white/i);
  });
});
