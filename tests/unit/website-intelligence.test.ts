import { describe, expect, it } from "vitest";
import { WebsiteAnalysisError } from "@/lib/domain/errors";
import { assertSafeWebsiteUrl } from "@/lib/websites/safe-analyzer";
import {
  classifyWebsitePage,
  readablePageContent,
} from "@/lib/website-intelligence/crawler/page-parser";
import { KnowledgeExtractorService } from "@/lib/website-intelligence/extraction/knowledge-extractor";
import { BrandStyleDetectorService } from "@/lib/website-intelligence/extraction/style-detector";
import { canImportIntoExistingKnowledge } from "@/lib/website-intelligence/approvals/approval-service";
import type { CrawledWebsite } from "@/lib/website-intelligence/types";

const website: CrawledWebsite = {
  name: "North Star Coffee",
  description: "A friendly speciality coffee cafe for the local community.",
  industryClues: ["Coffee"],
  products: [
    { name: "House Espresso", description: "Our signature coffee blend." },
  ],
  services: [
    { name: "Private Hire", description: "Book the cafe for an evening." },
  ],
  audienceClues: ["Local coffee lovers and remote workers"],
  socialLinks: [],
  logoUrl: "https://example.com/logo.png",
  prominentColours: ["#112233", "#F4EBDD"],
  fonts: ["Inter"],
  callsToAction: ["Book a table"],
  contentHash: "hash",
  warnings: [],
  pages: [
    {
      url: "https://example.com/",
      title: "North Star Coffee",
      description: "A friendly speciality coffee cafe.",
      pageType: "homepage",
      headings: ["Speciality coffee for our community"],
      bodyText:
        "Welcome to our cafe. Our House Espresso is made for local coffee lovers.",
      contentHash: "page-hash",
      metadata: { images: ["https://example.com/hero.jpg"] },
    },
    {
      url: "https://example.com/services",
      title: "Services",
      description: "Private venue hire.",
      pageType: "service",
      headings: ["Private Hire"],
      bodyText: "Book our cafe for an evening.",
      contentHash: "service-hash",
      metadata: {},
    },
  ],
};

describe("Website Intelligence URL security", () => {
  it("rejects non-web and local-network URLs", async () => {
    await expect(
      assertSafeWebsiteUrl("file:///etc/passwd"),
    ).rejects.toBeInstanceOf(WebsiteAnalysisError);
    await expect(
      assertSafeWebsiteUrl("http://localhost:3000"),
    ).rejects.toBeInstanceOf(WebsiteAnalysisError);
  });
});

describe("Website Intelligence parsing and extraction", () => {
  it("classifies priority business pages", () => {
    expect(classifyWebsitePage("https://example.com/")).toBe("HOME");
    expect(classifyWebsitePage("https://example.com/shop/candles")).toBe(
      "PRODUCTS",
    );
    expect(classifyWebsitePage("https://example.com/privacy")).toBe("OTHER");
  });

  it("produces bounded readable page content", () => {
    const content = readablePageContent({
      title: "About",
      description: "Our story",
      headings: ["Built locally"],
      bodyText: "A".repeat(120_000),
    });
    expect(content).toContain("Built locally");
    expect(content.length).toBeLessThanOrEqual(100_000);
  });

  it("extracts typed business suggestions without mutating knowledge", () => {
    const extracted = new KnowledgeExtractorService().extract(website);
    expect(extracted.businessType).toBe("CAFE");
    expect(extracted.products[0]).toMatchObject({
      name: "House Espresso",
      sourceUrl: "https://example.com/",
    });
    expect(extracted.services[0].name).toBe("Private Hire");
  });

  it("detects style signals from evidence", () => {
    expect(new BrandStyleDetectorService().detect(website)).toMatchObject({
      visualStyle: "Friendly",
      typography: "Sans-serif",
      colours: ["#112233", "#F4EBDD"],
    });
  });
});

describe("Website Intelligence approval rules", () => {
  it("imports only into empty Brand Knowledge fields", () => {
    expect(canImportIntoExistingKnowledge(null)).toBe(true);
    expect(canImportIntoExistingKnowledge("")).toBe(true);
    expect(canImportIntoExistingKnowledge("User-approved description")).toBe(
      false,
    );
  });
});
