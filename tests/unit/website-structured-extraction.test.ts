import { describe, expect, it } from "vitest";

import {
  extractStructuredFromPage,
  mergePageExtractions,
  proposeContentOpportunities,
  scoreWebsiteAssetQuality,
} from "@/lib/business-research/structured-extraction";

describe("website structured extraction", () => {
  it("extracts products, features, FAQs and offers with source URLs", () => {
    const extraction = extractStructuredFromPage({
      url: "https://example.com/features",
      pageType: "service",
      title: "Features",
      markdown: `
# Growth Suite
Our flagship product for teams.

## Features
- Automated reporting
- Team collaboration

## FAQ
### How does pricing work?
Plans start from £49 per month.

### Why should I switch?
Because setup takes less than a day.

## Offer
Limited-time free trial for new customers.
`,
    });
    expect(extraction.products.length + extraction.services.length).toBeGreaterThan(
      0,
    );
    expect(extraction.features.some((item) => /reporting/i.test(item.value))).toBe(
      true,
    );
    expect(extraction.faqs.some((item) => /pricing/i.test(item.question))).toBe(
      true,
    );
    expect(extraction.faqs[0]?.sourceUrl).toBe("https://example.com/features");
    expect(
      extraction.offers.some((item) => /free trial/i.test(item.value)),
    ).toBe(true);
  });

  it("merges multi-page findings and proposes content opportunities", () => {
    const home = extractStructuredFromPage({
      url: "https://example.com/",
      markdown: "# Home\nWe help local clinics grow.",
      title: "ClinicFlow",
    });
    const faq = extractStructuredFromPage({
      url: "https://example.com/faq",
      markdown: `
## FAQ
### How long is onboarding?
Most clinics are live in under a week.
`,
    });
    const merged = mergePageExtractions([home, faq]);
    const opportunities = proposeContentOpportunities(merged);
    expect(merged.faqs.length).toBeGreaterThan(0);
    expect(opportunities.some((item) => item.opportunityType === "FAQ")).toBe(
      true,
    );
  });

  it("never turns cookie or privacy chrome into a content idea", () => {
    const extraction = extractStructuredFromPage({
      url: "https://example.com/about",
      title: "About",
      markdown: `
## Features
- Privacy Overview
- Essential Cookies
- Private dining
`,
    });

    const opportunities = proposeContentOpportunities(extraction);
    expect(opportunities.some((item) => /privacy|cookie/i.test(item.title))).toBe(
      false,
    );
    expect(opportunities.some((item) => /private dining/i.test(item.title))).toBe(
      true,
    );
  });

  it("filters low-quality website assets", () => {
    expect(
      scoreWebsiteAssetQuality({
        url: "https://example.com/pixel.gif",
        width: 1,
        height: 1,
        inferredAssetType: "icon",
      }).reject,
    ).toBe(true);
    expect(
      scoreWebsiteAssetQuality({
        url: "https://example.com/product-hero.jpg",
        width: 1600,
        height: 1200,
        inferredAssetType: "product_photo",
        altText: "Product on table",
      }).reject,
    ).toBe(false);
  });
});
