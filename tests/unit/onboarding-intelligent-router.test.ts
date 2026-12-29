import { describe, expect, it } from "vitest";
import {
  extractDetectedPlatformsFromUrls,
  resolveIntelligentRenderPath,
  resolveOnboardingPlatformPlan,
} from "@/lib/onboarding/intelligent-router";

describe("onboarding intelligent router", () => {
  it("extracts social platforms from website profile URLs", () => {
    const platforms = extractDetectedPlatformsFromUrls([
      "https://www.instagram.com/canalstreetcoffee/",
      "https://www.tiktok.com/@canalstreetcoffee",
      "https://www.linkedin.com/company/brandforge",
      "https://x.com/brandforge",
      "https://facebook.com/canalstreetcoffee",
    ]);
    expect(platforms).toEqual(
      expect.arrayContaining([
        "INSTAGRAM",
        "TIKTOK",
        "LINKEDIN",
        "X",
        "FACEBOOK",
      ]),
    );
  });

  it("routes SaaS businesses to LinkedIn Carousel + X Post + Short Video", () => {
    const plan = resolveOnboardingPlatformPlan({
      businessType: "SAAS",
      industry: "B2B SaaS Analytics",
      detectedPlatforms: ["LINKEDIN", "X"],
    });
    expect(plan[0].platform).toBe("LINKEDIN");
    expect(plan[0].format).toBe("CAROUSEL");
    expect(plan[1].platform).toBe("X");
    expect(plan[1].format).toBe("IMAGE_POST");
    expect(plan[2].format).toBe("SHORT_REEL");
  });

  it("routes cafés and restaurants to 2 Instagram Posts + 1 TikTok Video", () => {
    const plan = resolveOnboardingPlatformPlan({
      businessType: "HOSPITALITY",
      industry: "Specialty Coffee & Bakery",
      detectedPlatforms: ["INSTAGRAM"],
    });
    expect(plan[0]).toMatchObject({ platform: "INSTAGRAM", format: "IMAGE_POST" });
    expect(plan[1]).toMatchObject({ platform: "INSTAGRAM", format: "IMAGE_POST" });
    expect(plan[2]).toMatchObject({ platform: "TIKTOK", format: "SHORT_REEL" });
  });

  it("routes render paths intelligently by business type, platform, and photo availability", () => {
    expect(
      resolveIntelligentRenderPath({
        platform: "INSTAGRAM",
        format: "IMAGE_POST",
        businessType: "HOSPITALITY",
        industry: "Coffee Shop",
        hasStrongRealPhoto: true,
      }),
    ).toBe("ai_reference_recreate");

    expect(
      resolveIntelligentRenderPath({
        platform: "LINKEDIN",
        format: "CAROUSEL",
        businessType: "SAAS",
        industry: "Software",
        hasStrongRealPhoto: true,
      }),
    ).toBe("playwright_editorial_b2b");

    expect(
      resolveIntelligentRenderPath({
        platform: "X",
        format: "IMAGE_POST",
        businessType: "SAAS",
        industry: "AI Platform",
        hasStrongRealPhoto: false,
      }),
    ).toBe("playwright_editorial_b2b");

    expect(
      resolveIntelligentRenderPath({
        platform: "INSTAGRAM",
        format: "IMAGE_POST",
        businessType: "LOCAL_SERVICE",
        industry: "Plumbing",
        hasStrongRealPhoto: false,
      }),
    ).toBe("playwright_editorial_consumer");

    expect(
      resolveIntelligentRenderPath({
        platform: "TIKTOK",
        format: "SHORT_REEL",
        businessType: "HOSPITALITY",
        industry: "Restaurant",
        hasStrongRealPhoto: true,
      }),
    ).toBe("hyperframes_motion_video");
  });
});
