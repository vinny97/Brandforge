import { describe, expect, it } from "vitest";
import { storeBusinessResearchAssets } from "@/lib/business-research/private-assets";

describe("business research private assets", () => {
  it("copies approved MIME candidates into private storage without retaining provider URLs", async () => {
    const result = await storeBusinessResearchAssets(
      {
        workspaceId: "workspace-1",
        brandId: "brand-1",
        candidates: [{
          url: "https://firecrawl-cdn.example/home.png",
          sourceUrl: "https://example.com/",
          candidateType: "SCREENSHOT",
          confidence: "HIGH",
        }],
      },
      {
        assertPublicUrl: async (url) => new URL(url),
        fetcher: async () =>
          new Response(new Uint8Array([1, 2, 3]), {
            headers: { "Content-Type": "image/png" },
          }),
        storage: {
          upload: async () => ({ bucket: "brandforge-assets", path: "workspaces/workspace-1/brands/brand-1/sources/screenshot.png" }),
        },
      },
    );
    expect(result.assets[0]).toMatchObject({
      url: "workspaces/workspace-1/brands/brand-1/sources/screenshot.png",
      remoteUrl: "https://firecrawl-cdn.example/home.png",
    });
  });

  it("treats an unsafe MIME as a non-fatal asset warning", async () => {
    const result = await storeBusinessResearchAssets(
      {
        workspaceId: "workspace-1",
        brandId: "brand-1",
        candidates: [{
          url: "https://example.com/logo.svg",
          sourceUrl: "https://example.com/",
          candidateType: "LOGO",
          confidence: "HIGH",
        }],
      },
      {
        assertPublicUrl: async (url) => new URL(url),
        fetcher: async () => new Response("<svg />", { headers: { "Content-Type": "image/svg+xml" } }),
        storage: { upload: async () => ({ bucket: "unused", path: "unused" }) },
      },
    );
    expect(result.assets).toEqual([]);
    expect(result.warnings).toEqual(["BUSINESS_LOGO_NOT_FOUND"]);
  });
});
