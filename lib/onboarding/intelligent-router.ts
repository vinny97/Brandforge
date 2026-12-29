import type { PreviewBusinessType } from "./preview-content";

export type DetectedSocialPlatform =
  | "INSTAGRAM"
  | "TIKTOK"
  | "LINKEDIN"
  | "X"
  | "FACEBOOK";

export type OnboardingPlatformSlot = {
  platform: DetectedSocialPlatform;
  format: "IMAGE_POST" | "CAROUSEL" | "SHORT_REEL";
  rationaleHint: string;
};

export type OnboardingRenderPath =
  | "ai_reference_recreate"
  | "playwright_editorial_b2b"
  | "playwright_editorial_consumer"
  | "hyperframes_motion_video";

/**
 * Extracts detected social platforms from scraped `brand_sources` URLs
 * (e.g. instagram.com, tiktok.com, linkedin.com, x.com / twitter.com, facebook.com).
 */
export function extractDetectedPlatformsFromUrls(
  urls: Array<string | null | undefined>,
): DetectedSocialPlatform[] {
  const found = new Set<DetectedSocialPlatform>();
  for (const raw of urls) {
    const u = String(raw || "").toLowerCase();
    if (!u) continue;
    if (u.includes("instagram.com") || u.includes("instagr.am")) {
      found.add("INSTAGRAM");
    }
    if (u.includes("tiktok.com")) {
      found.add("TIKTOK");
    }
    if (u.includes("linkedin.com")) {
      found.add("LINKEDIN");
    }
    if (u.includes("x.com/") || u.includes("twitter.com")) {
      found.add("X");
    }
    if (u.includes("facebook.com") || u.includes("fb.com")) {
      found.add("FACEBOOK");
    }
  }
  return Array.from(found);
}

function isB2bOrSaasProfile(
  businessType: PreviewBusinessType,
  industry?: string | null,
): boolean {
  if (
    businessType === "SAAS" ||
    businessType === "AGENCY" ||
    businessType === "PROFESSIONAL_SERVICES"
  ) {
    return true;
  }
  const ind = String(industry || "").toLowerCase();
  return /\b(saas|software|b2b|tech|ai|platform|crm|analytics|fintech|devtool|consulting|accountant|solicitor|law firm|agency|marketing agency)\b/.test(
    ind,
  );
}

function isVisualConsumerProfile(
  businessType: PreviewBusinessType,
  industry?: string | null,
): boolean {
  if (
    businessType === "HOSPITALITY" ||
    businessType === "BEAUTY_WELLNESS" ||
    businessType === "ECOMMERCE" ||
    businessType === "CREATOR"
  ) {
    return true;
  }
  const ind = String(industry || "").toLowerCase();
  return /\b(cafe|café|coffee|restaurant|bar|pub|tapas|bakery|patisserie|food|drink|salon|hair|barber|beauty|spa|gym|pilates|yoga|fitness|florist|flower|boutique|retail|fashion|jewel|hotel)\b/.test(
    ind,
  );
}

/**
 * Decides the optimal 3-post platform & format mix for onboarding based on
 * business model, industry, and detected social channels from the website scan.
 *
 * Examples:
 * - SaaS / B2B / Agency -> LinkedIn Carousel + X (Twitter) Post + Short Product Video
 * - Café / Restaurant / Salon / Gym / Florist -> 2 Instagram Posts + 1 TikTok Video
 * - Local Trades / Services -> Facebook/Instagram Offer + LinkedIn/Instagram Proof + Short Video
 */
export function resolveOnboardingPlatformPlan(input: {
  businessType: PreviewBusinessType;
  industry?: string | null;
  detectedPlatforms?: DetectedSocialPlatform[];
}): [OnboardingPlatformSlot, OnboardingPlatformSlot, OnboardingPlatformSlot] {
  const detected = new Set(input.detectedPlatforms ?? []);
  const b2b = isB2bOrSaasProfile(input.businessType, input.industry);
  const visualConsumer = isVisualConsumerProfile(
    input.businessType,
    input.industry,
  );

  // 1. SaaS / B2B / Agency / Professional Services (or explicit LinkedIn/X-only presence)
  const onlyB2bChannels =
    (detected.has("LINKEDIN") || detected.has("X")) &&
    !detected.has("INSTAGRAM") &&
    !detected.has("TIKTOK");

  if (b2b || onlyB2bChannels) {
    const videoPlatform: DetectedSocialPlatform =
      detected.has("X") && !detected.has("LINKEDIN") ? "X" : "LINKEDIN";
    return [
      {
        platform: "LINKEDIN",
        format: "CAROUSEL",
        rationaleHint:
          "Structured LinkedIn carousel built to earn saves and B2B decision-maker reach.",
      },
      {
        platform: "X",
        format: "IMAGE_POST",
        rationaleHint:
          "Sharp X post paired with a clean visual card designed for quick founder & buyer engagement.",
      },
      {
        platform: videoPlatform,
        format: "SHORT_REEL",
        rationaleHint:
          "Short product motion video highlighting your core value proposition in seconds.",
      },
    ];
  }

  // 2. Visual Consumer Brands (Café, Restaurant, Bar, Salon, Barber, Gym, Florist, Retail)
  if (visualConsumer || detected.has("INSTAGRAM") || detected.has("TIKTOK")) {
    return [
      {
        platform: "INSTAGRAM",
        format: "IMAGE_POST",
        rationaleHint:
          "Scroll-stopping Instagram feed post built around your real photography and brand look.",
      },
      {
        platform: "INSTAGRAM",
        format: "IMAGE_POST",
        rationaleHint:
          "Second distinct Instagram angle to keep your grid varied and engaging.",
      },
      {
        platform: "TIKTOK",
        format: "SHORT_REEL",
        rationaleHint:
          "Vertical 9:16 TikTok & Reels video paced to capture local discovery.",
      },
    ];
  }

  // 3. Local Trades / General Services
  const slot1Platform: DetectedSocialPlatform = detected.has("FACEBOOK")
    ? "FACEBOOK"
    : "INSTAGRAM";
  const slot2Platform: DetectedSocialPlatform = detected.has("LINKEDIN")
    ? "LINKEDIN"
    : "FACEBOOK";
  return [
    {
      platform: slot1Platform,
      format: "IMAGE_POST",
      rationaleHint:
        "Clear local trust & offer post tailored for nearby customers.",
    },
    {
      platform: slot2Platform,
      format: "IMAGE_POST",
      rationaleHint:
        "Proof-focused post highlighting why local customers choose you.",
    },
    {
      platform: "TIKTOK",
      format: "SHORT_REEL",
      rationaleHint:
        "Short vertical promo video ready for TikTok, Reels, and local social feeds.",
    },
  ];
}

/**
 * Intelligent Rendering Path Router used during creative generation.
 * Decides whether a post should use Multi-Image AI Reference Recreate (Nano Banana 3/2)
 * or crisp Playwright Editorial layouts (for SaaS/B2B/LinkedIn Carousels/X cards or
 * brands without strong real photography).
 */
export function resolveIntelligentRenderPath(input: {
  platform?: string | null;
  format?: string | null;
  businessType?: PreviewBusinessType | null;
  industry?: string | null;
  hasStrongRealPhoto: boolean;
  isShortVideo?: boolean;
}): OnboardingRenderPath {
  if (
    input.isShortVideo ||
    String(input.format || "").toUpperCase() === "SHORT_REEL"
  ) {
    return "hyperframes_motion_video";
  }

  const platformUpper = String(input.platform || "").toUpperCase();
  const formatUpper = String(input.format || "").toUpperCase();
  const b2b =
    (input.businessType
      ? isB2bOrSaasProfile(input.businessType, input.industry)
      : isB2bOrSaasProfile("OTHER", input.industry)) ||
    platformUpper === "LINKEDIN" ||
    platformUpper === "X" ||
    platformUpper === "TWITTER";

  // SaaS / B2B / LinkedIn Carousels / X visual cards need razor-sharp typography
  // and clean editorial hierarchy rather than AI-reimagined photo composites.
  if (b2b || formatUpper.includes("CAROUSEL")) {
    return "playwright_editorial_b2b";
  }

  // Visual consumer brands with a real product/venue photo get studio-grade
  // Multi-Image AI Reference Recreate (Nano Banana 3 / Nano Banana 2).
  if (input.hasStrongRealPhoto) {
    return "ai_reference_recreate";
  }

  // Fallback for businesses without strong real photography
  return "playwright_editorial_consumer";
}
