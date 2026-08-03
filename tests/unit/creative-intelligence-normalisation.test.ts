import { describe, expect, it } from "vitest";

import {
  assessCreativeEligibility,
  dedupeHashForMetaAd,
  normalizeMetaAd,
} from "@/lib/creative-intelligence/service";

describe("Meta Ad collection normalisation", () => {
  it("normalises nested carousel cards and retains a safe source record", () => {
    const ad = normalizeMetaAd({
      id: "ad-42",
      snapshot: { url: "https://www.facebook.com/ads/library/?id=42" },
      pageName: "Competitor",
      adCreativeBody: "A public ad body",
      adCreativeLinkTitle: "A public headline",
      cards: [
        { image_url: "https://cdn.example.com/one.png" },
        { imageUrl: "https://cdn.example.com/two.png" },
        { imageUrl: "https://cdn.example.com/one.png" },
      ],
    });

    expect(ad).toMatchObject({
      externalAdId: "ad-42",
      sourceUrl: "https://www.facebook.com/ads/library/?id=42",
      bodyText: "A public ad body",
      headline: "A public headline",
      mediaType: "CAROUSEL",
      mediaUrls: [
        "https://cdn.example.com/one.png",
        "https://cdn.example.com/two.png",
      ],
    });
  });

  it("produces the same de-duplication hash when a provider changes media order", () => {
    const first = normalizeMetaAd({
      id: "ad-42",
      url: "https://www.facebook.com/ads/library/?id=42",
      images: [
        "https://cdn.example.com/one.png",
        "https://cdn.example.com/two.png",
      ],
    });
    const second = normalizeMetaAd({
      id: "ad-42",
      url: "https://www.facebook.com/ads/library/?id=42",
      images: [
        "https://cdn.example.com/two.png",
        "https://cdn.example.com/one.png",
      ],
    });

    expect(first).not.toBeNull();
    expect(second).not.toBeNull();
    expect(dedupeHashForMetaAd(first!)).toBe(dedupeHashForMetaAd(second!));
  });

  it("rejects records without a public HTTPS source URL", () => {
    expect(
      normalizeMetaAd({
        id: "bad",
        url: "http://127.0.0.1/private",
        imageUrls: ["https://cdn.example.com/image.png"],
      }),
    ).toBeNull();
  });

  it("filters unsupported and low-signal records before analysis", () => {
    expect(
      assessCreativeEligibility({
        mediaType: "VIDEO",
        mediaUrls: ["https://cdn.example.com/video.mp4"],
        headline: "A useful headline",
        bodyText: "Useful copy",
      }),
    ).toMatchObject({ eligible: false, mediaQualityScore: 0.9 });
    expect(
      assessCreativeEligibility({
        mediaType: "CAROUSEL",
        mediaUrls: [
          "https://cdn.example.com/one.png",
          "https://cdn.example.com/two.png",
        ],
        headline: "Three ways to simplify customer onboarding",
        bodyText: "A useful educational structure for service businesses.",
        advertiserName: "Example advertiser",
      }),
    ).toMatchObject({ eligible: true, patternUsefulnessScore: 0.8 });
  });
});
