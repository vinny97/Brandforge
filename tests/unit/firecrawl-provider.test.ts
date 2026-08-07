import { describe, expect, it } from "vitest";
import {
  FirecrawlBusinessResearchProvider,
  rankBusinessResearchLinks,
} from "@/lib/business-research/providers/firecrawl";

const response = (data: unknown) =>
  new Response(JSON.stringify({ success: true, data }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });

const request = {
  workspaceId: "w",
  brandId: "b",
  requestedUrl: "https://example.com/",
  scanType: "FAST_SCAN" as const,
  pageBudget: 5,
  scanVersion: "test-v1",
  pageSelectionVersion: "test-pages-v1",
  idempotencyKey: "test-fast-scan",
};

describe("Firecrawl business research provider", () => {
  it("uses bounded v2 scrapes and normalizes a focused homepage scan", async () => {
    const requests: Array<{ url: string; body: Record<string, unknown> }> = [];
    const provider = new FirecrawlBusinessResearchProvider("test-key", {
      assertPublicUrl: async (url) => new URL(url),
      fetcher: async (url, init) => {
        const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
        requests.push({ url: String(url), body });
        if (String(url).endsWith("/map"))
          return new Response(
            JSON.stringify({
              success: true,
              links: [{ url: "https://example.com/contact", title: "Contact" }],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        if (String(body.url).endsWith("/about"))
          return response({
            markdown: "About our coffee shop",
            metadata: { sourceURL: body.url, title: "About" },
            links: [],
            images: [],
          });
        if (String(body.url).endsWith("/contact"))
          return response({
            markdown: "Contact us",
            metadata: { sourceURL: body.url, title: "Contact" },
            links: [],
            images: [],
          });
        return response({
          markdown:
            "# Our coffee\n![Fresh coffee bag](/assets/coffee.jpg)\nSpeciality coffee and cakes for the local community.",
          metadata: {
            sourceURL: "https://example.com/",
            title: "Example Coffee",
            description: "Coffee and cakes",
          },
          links: ["/about", "/login", "https://instagram.com/examplecoffee"],
          images: ["/assets/logo.png", "/assets/coffee.jpg"],
          screenshot: "https://cdn.example.com/home.png",
          branding: {
            images: { logo: "/assets/logo.png" },
            colors: ["#123456"],
          },
          json: {
            business_name: "Example Coffee",
            business_description_evidence: [
              "Speciality coffee and cakes for the local community.",
            ],
            products: [{ name: "House blend", description: "Roasted weekly" }],
            services: [],
            features: [],
            target_customers: ["Local coffee lovers"],
            locations: ["Milton Keynes"],
            key_differentiators: ["Locally roasted"],
            claims: [],
            social_profiles: {
              instagram: "https://instagram.com/examplecoffee",
            },
          },
        });
      },
    });

    const result = await provider.runFastScan(request);

    expect(requests[0]?.url).toBe("https://api.firecrawl.dev/v2/scrape");
    expect(requests[0]?.body.formats).toContain("branding");
    // Homepage scrape requests schema-based JSON extraction for evidence.
    expect(requests[0]?.body.formats).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: "json", schema: expect.any(Object) }),
      ]),
    );
    expect(result).toMatchObject({
      provider: "FIRECRAWL",
      canonicalUrl: "https://example.com/",
    });
    expect(result.pages).toHaveLength(3);
    expect(result.screenshot?.candidateType).toBe("SCREENSHOT");
    expect(result.logoCandidates[0]?.url).toBe(
      "https://example.com/assets/logo.png",
    );
    expect(
      result.imageCandidates.find((asset) => asset.url.endsWith("coffee.jpg"))
        ?.websiteContext,
    ).toMatchObject({
      altText: "Fresh coffee bag",
      nearbyHeading: "Our coffee",
      inferredAssetType: "packaging_photo",
      approvalStatus: "proposed",
    });
    expect(result.socialUrls).toEqual(["https://instagram.com/examplecoffee"]);
    expect(result.firecrawlStructuredFacts).toMatchObject({
      businessName: "Example Coffee",
      products: [expect.objectContaining({ name: "House blend" })],
      locations: ["Milton Keynes"],
    });
    expect(result.products.some((item) => /house blend/i.test(item.name))).toBe(
      true,
    );
    expect(requests.some((item) => item.url.endsWith("/map"))).toBe(true);
    // Secondary pages should not request expensive JSON extraction.
    const secondary = requests.filter(
      (item) =>
        item.url.endsWith("/scrape") &&
        String(item.body.url).includes("/about"),
    );
    for (const item of secondary) {
      const formats = item.body.formats as unknown[];
      expect(
        formats.some(
          (format) =>
            format &&
            typeof format === "object" &&
            (format as { type?: string }).type === "json",
        ),
      ).toBe(false);
    }
  });

  it("keeps a failed secondary page as a warning rather than failing the scan", async () => {
    const provider = new FirecrawlBusinessResearchProvider("test-key", {
      assertPublicUrl: async (url) => new URL(url),
      fetcher: async (_url, init) => {
        const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
        if (String(body.url).endsWith("/about"))
          throw new Error("secondary page down");
        return response({
          markdown: "Homepage content",
          metadata: { sourceURL: "https://example.com/" },
          links: ["/about"],
          images: [],
        });
      },
    });
    const result = await provider.runFastScan({ ...request, pageBudget: 2 });
    expect(result.pages).toHaveLength(1);
    expect(result.warnings).toContain("SECONDARY_PAGE_FAILED");
  });

  it("ranks same-domain high-value pages and excludes account/legal routes", () => {
    expect(
      rankBusinessResearchLinks(
        [
          { url: "/login", label: "Sign in" },
          { url: "/privacy", label: "Privacy" },
          { url: "/pricing", label: "Pricing" },
          { url: "https://outside.example/about", label: "External" },
          { url: "/about?utm_source=test", label: "Our story" },
        ],
        "https://example.com/",
        3,
      ),
    ).toEqual([
      { url: "https://example.com/about", label: "Our story" },
      { url: "https://example.com/pricing", label: "Pricing" },
    ]);
  });

  it("rejects an unbounded FAST_SCAN before making a provider request", async () => {
    const provider = new FirecrawlBusinessResearchProvider("test-key", {
      assertPublicUrl: async (url) => new URL(url),
      fetcher: async () => response({}),
    });
    await expect(
      provider.runFastScan({ ...request, pageBudget: 7 }),
    ).rejects.toMatchObject({
      code: "FIRECRAWL_PAGE_BUDGET_REQUIRED",
    });
  });
});
