import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { storeBusinessResearchAssets } from "@/lib/business-research/private-assets";

describe("business research private assets", () => {
  it("copies approved MIME candidates into private storage without retaining provider URLs", async () => {
    const image = await sharp({
      create: {
        width: 800,
        height: 1000,
        channels: 3,
        background: "#734f96",
      },
    })
      .png()
      .toBuffer();
    const result = await storeBusinessResearchAssets(
      {
        workspaceId: "workspace-1",
        brandId: "brand-1",
        candidates: [
          {
            url: "https://firecrawl-cdn.example/home.png",
            sourceUrl: "https://example.com/",
            candidateType: "SCREENSHOT",
            confidence: "HIGH",
          },
        ],
      },
      {
        assertPublicUrl: async (url) => new URL(url),
        fetcher: async () =>
          new Response(image, {
            headers: { "Content-Type": "image/png" },
          }),
        storage: {
          upload: async () => ({
            bucket: "brandforge-assets",
            path: "workspaces/workspace-1/brands/brand-1/sources/screenshot.png",
          }),
        },
      },
    );
    expect(result.assets[0]).toMatchObject({
      url: "workspaces/workspace-1/brands/brand-1/sources/screenshot.png",
      remoteUrl: "https://firecrawl-cdn.example/home.png",
      width: 800,
      height: 1000,
    });
    expect(result.assets[0]?.sourceFingerprint).toHaveLength(64);
  });

  it("deduplicates identical downloaded images before private storage", async () => {
    const image = await sharp({
      create: {
        width: 720,
        height: 900,
        channels: 3,
        background: "#ffffff",
      },
    })
      .jpeg()
      .toBuffer();
    let uploads = 0;
    const result = await storeBusinessResearchAssets(
      {
        workspaceId: "workspace-1",
        brandId: "brand-1",
        candidates: [
          {
            url: "https://cdn.example.com/product-a.jpg",
            sourceUrl: "https://example.com/products",
            candidateType: "IMAGE",
            confidence: "MEDIUM",
          },
          {
            url: "https://cdn.example.com/product-copy.jpg",
            sourceUrl: "https://example.com/shop",
            candidateType: "IMAGE",
            confidence: "MEDIUM",
          },
        ],
      },
      {
        assertPublicUrl: async (url) => new URL(url),
        fetcher: async () =>
          new Response(image, { headers: { "Content-Type": "image/jpeg" } }),
        storage: {
          upload: async () => {
            uploads += 1;
            return {
              bucket: "brandforge-assets",
              path: `asset-${uploads}.jpg`,
            };
          },
        },
      },
    );
    expect(result.assets).toHaveLength(1);
    expect(uploads).toBe(1);
    expect(result.warnings).toContain("BUSINESS_IMAGE_DUPLICATE_SKIPPED");
  });

  it("treats an unsafe MIME as a non-fatal asset warning", async () => {
    const result = await storeBusinessResearchAssets(
      {
        workspaceId: "workspace-1",
        brandId: "brand-1",
        candidates: [
          {
            url: "https://example.com/logo.svg",
            sourceUrl: "https://example.com/",
            candidateType: "LOGO",
            confidence: "HIGH",
          },
        ],
      },
      {
        assertPublicUrl: async (url) => new URL(url),
        fetcher: async () =>
          new Response("<svg />", {
            headers: { "Content-Type": "image/svg+xml" },
          }),
        storage: { upload: async () => ({ bucket: "unused", path: "unused" }) },
      },
    );
    expect(result.assets).toEqual([]);
    expect(result.warnings).toEqual(["BUSINESS_LOGO_NOT_FOUND"]);
  });
});
