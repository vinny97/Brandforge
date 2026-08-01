import { describe, expect, it } from "vitest";
import { PexelsStockProvider } from "@/lib/stock/providers/pexels";
import { buildStockSearchQuery, stockSearchRequest } from "@/lib/stock/query";
import { scoreStockCandidate } from "@/lib/stock/scoring";

describe("licensed stock provider abstraction", () => {
  it("queries Pexels with orientation and maps attribution provenance", async () => {
    let requestedUrl = "";
    let authorization = "";
    const provider = new PexelsStockProvider(
      "pexels-test-key",
      async (url, init) => {
        requestedUrl = String(url);
        authorization = String(
          (init?.headers as Record<string, string>)?.Authorization,
        );
        return new Response(
          JSON.stringify({
            photos: [
              {
                id: 42,
                width: 2400,
                height: 3600,
                url: "https://www.pexels.com/photo/42/",
                photographer: "Jamie Example",
                photographer_url: "https://www.pexels.com/@jamie",
                alt: "Founder working at a laptop",
                src: {
                  original: "https://images.pexels.com/photos/42/original.jpeg",
                  portrait: "https://images.pexels.com/photos/42/portrait.jpeg",
                },
              },
            ],
          }),
          { status: 200 },
        );
      },
    );
    const results = await provider.searchPhotos({
      query: "overwhelmed startup founder working at laptop vertical",
      orientation: "portrait",
      minimumWidth: 800,
      minimumHeight: 1200,
      pageSize: 12,
      safeSearch: true,
    });
    expect(requestedUrl).toContain("api.pexels.com/v1/search");
    expect(requestedUrl).toContain("orientation=portrait");
    expect(authorization).toBe("pexels-test-key");
    expect(results[0]).toMatchObject({
      id: "42",
      imageUrl: "https://images.pexels.com/photos/42/portrait.jpeg",
      provenance: {
        provider: "pexels",
        providerAssetId: "42",
        photographerName: "Jamie Example",
        licenceName: "Pexels License",
        licenceUrl: "https://www.pexels.com/license/",
      },
    });
  });

  it("generates concise visual queries instead of sending a caption", () => {
    const query = buildStockSearchQuery({
      slideRole: "hook",
      visualIntent: "Business handshake and rocket growth for a busy founder",
      audience: "SaaS founders",
      businessCategory: "software",
      mood: "calm",
    });
    expect(query.split(" ").length).toBeLessThanOrEqual(12);
    expect(query).not.toMatch(/handshake|rocket growth/i);
    expect(
      stockSearchRequest({ query, orientation: "portrait" }),
    ).toMatchObject({
      minimumWidth: 800,
      minimumHeight: 1200,
      safeSearch: true,
    });
  });

  it("penalises clichés, repeated use, risky people and duplicates", () => {
    const clean = scoreStockCandidate({
      semanticRelevance: 0.9,
      visualQuality: 0.9,
      orientationFit: 1,
      compositionSpace: 0.8,
      brandMoodFit: 0.9,
      subjectClarity: 0.9,
    });
    const risky = scoreStockCandidate({
      semanticRelevance: 0.9,
      visualQuality: 0.9,
      orientationFit: 1,
      compositionSpace: 0.8,
      brandMoodFit: 0.9,
      subjectClarity: 0.9,
      clichePenalty: 0.7,
      recentUsagePenalty: 0.6,
      personRiskPenalty: 0.8,
      duplicationPenalty: 1,
    });
    expect(clean.total).toBeGreaterThan(risky.total);
    expect(risky.total).toBeGreaterThanOrEqual(0);
  });
});
