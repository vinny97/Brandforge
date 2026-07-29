import { describe, expect, it } from "vitest";
import { FirecrawlBusinessResearchProvider } from "@/lib/business-research/providers/firecrawl";

const response = (data: unknown) => new Response(JSON.stringify({ success: true, data }), { status: 200, headers: { "Content-Type": "application/json" } });

describe("Firecrawl business research provider", () => {
  it("normalizes a focused homepage scan without leaking Firecrawl response types", async () => {
    const provider = new FirecrawlBusinessResearchProvider("test-key", async (_url, request) => {
      const body = JSON.parse(String(request?.body));
      if (body.url.endsWith("/about")) return response({ markdown: "About our coffee shop", metadata: { sourceURL: body.url, title: "About" }, links: [], images: [] });
      return response({
        markdown: "Speciality coffee and cakes for the local community.",
        metadata: { sourceURL: "https://example.com/", title: "Example Coffee", description: "Coffee and cakes" },
        links: ["/about", "https://instagram.com/examplecoffee"],
        images: ["/assets/logo.png", "/assets/coffee.jpg"],
        screenshot: "https://cdn.example.com/home.png",
      });
    });
    const result = await provider.runFastScan({ workspaceId: "w", brandId: "b", requestedUrl: "https://example.com/", scanType: "FAST_SCAN", maxPages: 5 });
    expect(result).toMatchObject({ provider: "FIRECRAWL", canonicalUrl: "https://example.com/" });
    expect(result.pages).toHaveLength(2);
    expect(result.screenshot?.candidateType).toBe("SCREENSHOT");
    expect(result.logoCandidates[0]?.url).toBe("https://example.com/assets/logo.png");
    expect(result.socialUrls).toEqual(["https://instagram.com/examplecoffee"]);
  });
});
