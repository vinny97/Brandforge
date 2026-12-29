import type { BusinessModel } from "@/lib/content-intelligence/types";
import { deriveBusinessClassification } from "@/lib/content-intelligence/classification";
import type { CreativeFormat } from "@/lib/creatives/strategy/types";
import type { WebsiteContentOpportunity } from "@/lib/business-research/structured-extraction";
import {
  selectPremiumPreviewTrio,
  type PremiumPreviewRole,
} from "./conversion/first-week-strategy";
import {
  resolveOnboardingPlatformPlan,
  type DetectedSocialPlatform,
} from "./intelligent-router";

export type PreviewBusinessType =
  | "SAAS"
  | "ECOMMERCE"
  | "LOCAL_SERVICE"
  | "HOSPITALITY"
  | "BEAUTY_WELLNESS"
  | "PROFESSIONAL_SERVICES"
  | "CREATOR"
  | "AGENCY"
  | "MARKETPLACE"
  | "OTHER";

export type PreviewContentItem = {
  itemKey: string;
  platform: DetectedSocialPlatform;
  format: "IMAGE_POST" | "CAROUSEL" | "SHORT_REEL";
  objective: string;
  contentPillar: string;
  topic: string;
  headline: string;
  caption: string;
  cta: string;
  rationale: string;
  recommendedDay: number;
  templateKey: string;
  previewScore: number;
  accessState: "FREE_PREVIEW" | "LOCKED";
  /** Free-preview role when selected as part of the premium trio. */
  premiumRole?: PremiumPreviewRole;
  /** Forced creative format for visual variety across free previews. */
  creativeFormat?: CreativeFormat;
  /** When false, render path must not invent product/UI imagery via AI. */
  allowAiBackground?: boolean;
  visualTreatmentLabel?: string;
  /** Exact first-party pages supporting this concept. */
  sourceUrls?: string[];
};

/** Map shared BusinessModel → onboarding preview platform group. */
export function previewBusinessTypeFromModel(
  model: BusinessModel,
): PreviewBusinessType {
  switch (model) {
    case "saas":
      return "SAAS";
    case "ecommerce":
    case "retail":
    case "subscription":
      return "ECOMMERCE";
    case "local_service":
      return "LOCAL_SERVICE";
    case "hospitality":
      return "HOSPITALITY";
    case "health_wellness":
      return "BEAUTY_WELLNESS";
    case "professional_service":
      return "PROFESSIONAL_SERVICES";
    case "agency":
      return "AGENCY";
    case "creator":
      return "CREATOR";
    case "marketplace":
      return "MARKETPLACE";
    default:
      return "OTHER";
  }
}

/** Minimum confidence to trust a stored (unconfirmed) classification. */
export const HIGH_CLASSIFICATION_CONFIDENCE = 0.7;

/**
 * Single shared classifier for onboarding, planning and render.
 * Uses the same rule engine as website business-model classification.
 *
 * Preference order when using {@link resolveBusinessModelForPreview}:
 * 1. Customer-confirmed classification
 * 2. Stored high-confidence classification
 * 3. Derive from latest approved profile fields
 */
export function inferBusinessModelFromProfile(input: {
  businessType?: string | null;
  industry?: string | null;
  description?: string | null;
  name?: string | null;
  businessModel?: BusinessModel | null;
}): BusinessModel {
  if (input.businessModel) return input.businessModel;
  // Flatten all profile fields into brand text so industry labels like "SaaS"
  // and "plumbing" hit the same rule engine as website scans.
  const profileBlob = [
    input.name,
    input.businessType,
    input.industry,
    input.description,
  ]
    .filter(Boolean)
    .join(" ");
  const derived = deriveBusinessClassification({
    workspaceId: "onboarding",
    brandId: "onboarding",
    brand: {
      name: input.name?.trim() || "Business",
      industry: input.industry,
      shortDescription: input.description || profileBlob,
      detailedDescription: profileBlob,
    },
    pages: profileBlob
      ? [
          {
            url: "profile://onboarding",
            title: "Brand profile",
            content: profileBlob,
          },
        ]
      : [],
  });
  return derived.businessModel;
}

/**
 * Resolve business model with confidence-aware precedence so stale/low-
 * confidence classifications do not lock the free preview forever.
 * When the customer changes category during review, pass customerConfirmed.
 */
export function resolveBusinessModelForPreview(input: {
  name?: string | null;
  businessType?: string | null;
  industry?: string | null;
  description?: string | null;
  storedModel?: BusinessModel | null;
  storedConfidence?: number | null;
  customerConfirmed?: boolean | null;
}): BusinessModel {
  const derived = () =>
    inferBusinessModelFromProfile({
      name: input.name,
      businessType: input.businessType,
      industry: input.industry,
      description: input.description,
    });

  if (input.customerConfirmed && input.storedModel) return input.storedModel;

  if (
    input.storedModel &&
    typeof input.storedConfidence === "number" &&
    input.storedConfidence >= HIGH_CLASSIFICATION_CONFIDENCE
  ) {
    return input.storedModel;
  }

  // Low-confidence or unconfirmed stored value: re-derive from latest profile.
  return derived();
}

/**
 * @deprecated Prefer inferBusinessModelFromProfile + previewBusinessTypeFromModel.
 * Kept as a thin adapter so existing call sites share one classifier.
 */
export function previewBusinessType(input: {
  businessType?: string | null;
  industry?: string | null;
  description?: string | null;
  name?: string | null;
  businessModel?: BusinessModel | null;
}): PreviewBusinessType {
  return previewBusinessTypeFromModel(inferBusinessModelFromProfile(input));
}

function firstUseful(value: string[], fallback: string) {
  return value.find((item) => item.trim().length > 2)?.trim() || fallback;
}

function platformFor(
  type: PreviewBusinessType,
  index: number,
): PreviewContentItem["platform"] {
  if (type === "SAAS" || type === "PROFESSIONAL_SERVICES")
    return index % 3 === 1 ? "LINKEDIN" : "INSTAGRAM";
  if (type === "LOCAL_SERVICE" || type === "HOSPITALITY")
    return index % 3 === 1 ? "FACEBOOK" : "INSTAGRAM";
  return index % 4 === 3 ? "LINKEDIN" : "INSTAGRAM";
}

function opportunityKey(
  opportunity: Pick<WebsiteContentOpportunity, "opportunityType" | "title">,
  index: number,
) {
  const slug = opportunity.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 42);
  return `evidence-${opportunity.opportunityType.toLowerCase()}-${slug || index + 1}`;
}

function opportunityTemplate(
  type: WebsiteContentOpportunity["opportunityType"],
) {
  if (type === "FAQ" || type === "OBJECTION") return "faq";
  if (type === "PROCESS") return "process";
  if (type === "FEATURE" || type === "BENEFIT") return "benefit-checklist";
  if (type === "OFFER") return "conversion";
  if (type === "TESTIMONIAL" || type === "PROOF") return "proof-point";
  return "product-spotlight";
}

function opportunityPillar(type: WebsiteContentOpportunity["opportunityType"]) {
  if (type === "FAQ" || type === "OBJECTION") return "Helpful answer";
  if (type === "PROCESS") return "How it works";
  if (type === "FEATURE" || type === "BENEFIT") return "Useful expertise";
  if (type === "OFFER") return "Current offer";
  if (type === "TESTIMONIAL" || type === "PROOF") return "Business proof";
  return type === "SERVICE" ? "Service spotlight" : "Product spotlight";
}

/**
 * Vertical-intelligence layer: backend seasonal/sports/weather triggers become
 * curated, honest preview concepts. Copy is deliberately idea-framed (never
 * presents an unverified special as a confirmed menu item or price).
 */
export type SeasonalPreviewCategory =
  | "matchday"
  | "festive"
  | "autumn"
  | "weather-warm"
  | "weather-cold"
  | "holiday"
  | "generic";

export function classifySeasonalHint(
  hint: string,
  now: Date = new Date(),
): SeasonalPreviewCategory {
  const text = hint.toLowerCase();
  if (/fixture|matchday|watch.party|live.screen|sports bar/.test(text))
    return "matchday";
  // Never emit pre-Christmas "festive special" copy after Dec 25.
  const isPostChristmasWindow =
    (now.getUTCMonth() === 11 && now.getUTCDate() >= 26) ||
    (now.getUTCMonth() === 0 && now.getUTCDate() <= 15);
  if (/christmas|festive|yule|winter drink|holiday drink/.test(text)) {
    return isPostChristmasWindow ? "weather-cold" : "festive";
  }
  if (/autumn|pumpkin|spiced|fall/.test(text)) return "autumn";
  if (/warm forecast/.test(text)) return "weather-warm";
  if (/cold forecast/.test(text)) return "weather-cold";
  if (/holiday|celebration|marketing moment|\d{4}-\d{2}-\d{2}/.test(text))
    return "holiday";
  return "generic";
}

const SEASONAL_COPY: Record<
  SeasonalPreviewCategory,
  (brandName: string) => { headline: string; caption: string }
> = {
  matchday: (name) => ({
    headline: `Matchday idea for ${name}`,
    caption:
      "Big screens, the fixtures that matter, and a table worth booking early. We plan matchday content around the games your regulars care about — a timely idea for the next big kickoff.",
  }),
  festive: () => ({
    headline: "A festive special in the making",
    caption:
      "The cosy season calls for something special. We're planning a festive, limited-time special for the holidays — here's a first idea for the direction. Tell us what you'd love to see.",
  }),
  autumn: () => ({
    headline: "Cosy season, cosy special",
    caption:
      "Shorter days are an excuse for warmer drinks and comfort menus. We're planning an autumn special to match the season — spiced, cosy, and worth the detour.",
  }),
  "weather-warm": () => ({
    headline: "A refreshing idea for warm days",
    caption:
      "When the temperature climbs, plans turn refreshing. A timely seasonal idea for the warm days ahead — and a reason to visit sooner.",
  }),
  "weather-cold": () => ({
    headline: "Cold days, cosy plans",
    caption:
      "When it's cold outside, the best ideas are indoors — warm drinks, comfort menus, and a cosy spot with your name on it. A timely seasonal idea.",
  }),
  holiday: (name) => ({
    headline: `A timely moment for ${name}`,
    caption:
      "There's a celebration on the horizon. We're planning a special to mark it — here's a first idea for the moment, made to feel unmistakably on-brand.",
  }),
  generic: (name) => ({
    headline: `A seasonal idea for ${name}`,
    caption:
      "Every season brings a reason to gather. We're planning a timely special around it — here's a first look at the direction.",
  }),
};

/** Triggers usually read "Context: detail" — prefer the detail as the topic. */
function seasonalHintTopic(hint: string): string {
  const match = hint.match(/^[^:]{0,60}:\s*(.+)$/);
  const detail = (match ? match[1] : hint).trim();
  return (detail || hint).slice(0, 120);
}

function seasonalPreviewItems(input: {
  hints: string[];
  businessType: PreviewBusinessType;
  cta: string;
  brandName: string;
}): PreviewContentItem[] {
  return input.hints.slice(0, 2).map((hint, index) => {
    const category = classifySeasonalHint(hint);
    const copy = SEASONAL_COPY[category](input.brandName);
    return {
      itemKey: `seasonal-promotion-${category}-${index + 1}`,
      platform: platformFor(input.businessType, index),
      format: "IMAGE_POST",
      objective: `Create a timely seasonal-special post (${category}) grounded in the business's real offerings.`,
      contentPillar: "Seasonal special",
      topic: `${copy.headline} — ${seasonalHintTopic(hint)}`,
      headline: copy.headline.slice(0, 180),
      caption: `${copy.caption} ${input.cta}.`
        .replace(/\s+/g, " ")
        .slice(0, 500),
      cta: input.cta,
      rationale:
        "Timely seasonal angle tailored to what your customers are looking for right now.",
      recommendedDay: 1,
      templateKey: "seasonal-special",
      previewScore: 10.4,
      accessState: "LOCKED",
    } satisfies PreviewContentItem;
  });
}

function isRawFaqHeadline(title: string) {
  const t = title.trim();
  return (
    t.endsWith("?") ||
    /^(what|where|when|how|do i|is there|does|can i|are there|is\s+[a-z])/i.test(
      t,
    )
  );
}

/**
 * Sombre or sensitive services (e.g. Funeral Flowers on a florist, Emergency Extraction
 * on a dentist) are real services, but should never be auto-picked as upbeat hero
 * onboarding promo posts when celebratory/everyday offerings exist.
 */
function isSensitiveOnboardingTopic(text: string) {
  return /\b(?:funeral|sympathy|bereavement|condolence|cremation|coffin|memorial\s+tribute|emergency\s+extraction|root\s+canal|debt\s+collection|divorce\s+litigation)\b/i.test(
    text,
  );
}

/** Turn Firecrawl findings into ranked concepts before generic planning seeds. */
function evidenceOpportunityItems(input: {
  opportunities: WebsiteContentOpportunity[];
  businessType: PreviewBusinessType;
  cta: string;
  /** The customer-selected offer gets a small, explicit planning advantage. */
  primaryOffer?: string | null;
}): PreviewContentItem[] {
  const primaryOffer = input.primaryOffer?.trim().toLocaleLowerCase() || null;
  const seen = new Set<string>();
  return input.opportunities
    .filter(
      (opportunity) =>
        opportunity.evidenceConfidence >= 0.45 &&
        opportunity.sourceUrls.length > 0 &&
        opportunity.title.trim().length >= 4 &&
        opportunity.summary.trim().length >= 8,
    )
    .filter((opportunity) => {
      const key =
        `${opportunity.opportunityType}:${opportunity.title}`.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 12)
    .map((opportunity, index) => {
      const isFaq =
        opportunity.opportunityType === "FAQ" ||
        isRawFaqHeadline(opportunity.title);
      const isSensitive = isSensitiveOnboardingTopic(
        `${opportunity.title} ${opportunity.summary}`,
      );
      const carouselPreferred =
        opportunity.recommendedFormats.includes("CAROUSEL") &&
        (opportunity.opportunityType === "FAQ" ||
          opportunity.opportunityType === "OBJECTION" ||
          opportunity.opportunityType === "PROCESS" ||
          opportunity.opportunityType === "FEATURE" ||
          opportunity.opportunityType === "BENEFIT");
      const contentPillar = opportunityPillar(opportunity.opportunityType);
      const mentionsPrimaryOffer =
        primaryOffer &&
        `${opportunity.title} ${opportunity.summary}`
          .toLocaleLowerCase()
          .includes(primaryOffer);
      return {
        itemKey: opportunityKey(opportunity, index),
        platform: platformFor(input.businessType, index),
        format: carouselPreferred ? "CAROUSEL" : "IMAGE_POST",
        objective: `Create a ${contentPillar.toLowerCase()} post using the cited website evidence.`,
        contentPillar,
        topic: opportunity.title.trim().slice(0, 180),
        headline: opportunity.title.trim().slice(0, 180),
        caption: `${opportunity.summary.trim()} ${input.cta}.`
          .replace(/\s+/g, " ")
          .slice(0, 500),
        cta: input.cta,
        rationale:
          "Highlights a real strength from your business that helps new customers choose you.",
        recommendedDay: index + 1,
        templateKey: opportunityTemplate(opportunity.opportunityType),
        previewScore: isSensitive
          ? 4.5
          : isFaq
            ? 6.2
            : 9.5 +
              opportunity.relevanceScore * 0.7 +
              opportunity.evidenceConfidence * 0.8 +
              (mentionsPrimaryOffer ? 2.5 : 0),
        accessState: "LOCKED",
        sourceUrls: [...new Set(opportunity.sourceUrls)].slice(0, 6),
      } satisfies PreviewContentItem;
    });
}

/**
 * Builds a varied, evidence-safe initial plan. It intentionally uses only
 * brand facts supplied by the scan, never guessed pricing, results or proof.
 */
export function buildPreviewContent(input: {
  name: string;
  shortDescription?: string | null;
  targetAudience?: string | null;
  businessType?: string | null;
  industry?: string | null;
  /** Prefer confirmed classification from brand_content_classifications. */
  businessModel?: BusinessModel | null;
  offerings: string[];
  cta?: string | null;
  includeLocked?: boolean;
  /** Concrete, source-linked opportunities extracted by the targeted scan. */
  contentOpportunities?: WebsiteContentOpportunity[];
  /** A confirmed offer the customer wants these first posts to prioritise. */
  primaryOffer?: string | null;
  /**
   * Backend business-intelligence hints (seasonal / sports / weather triggers).
   * Optional and fail-safe: absent hints produce the classic evidence-only plan.
   */
  seasonalHints?: string[];
  /** Social platforms detected from the brand's website links (e.g. INSTAGRAM, TIKTOK, LINKEDIN, X). */
  detectedPlatforms?: DetectedSocialPlatform[];
}): {
  businessType: PreviewBusinessType;
  businessModel: BusinessModel;
  items: PreviewContentItem[];
} {
  const cleanName =
    input.name
      .replace(/\s*\((?:copy|draft|old|test|new\s+site|v\d+)\)\s*$/i, "")
      .replace(/\s*[-–—|]\s*(?:copy|draft|home(?:page)?)\s*$/i, "")
      .replace(/\s+/g, " ")
      .trim() || input.name;
  const businessModel = inferBusinessModelFromProfile({
    name: cleanName,
    businessType: input.businessType,
    industry: input.industry,
    description: input.shortDescription,
    businessModel: input.businessModel,
  });
  const businessType = previewBusinessTypeFromModel(businessModel);
  const now = new Date();
  const isPostChristmasWindow =
    (now.getUTCMonth() === 11 && now.getUTCDate() >= 26) ||
    (now.getUTCMonth() === 0 && now.getUTCDate() <= 15);
  const nonSensitiveOfferings = input.offerings
    .filter((item) => !isSensitiveOnboardingTopic(item))
    .filter((item) =>
      isPostChristmasWindow
        ? !/\b(christmas|xmas|festive|boxing\s+day|santa|yule)\b/i.test(item)
        : true,
    )
    .map((item) =>
      item.replace(/^\s*\d+\s+(?=[a-zA-Z]{3,})/, "").trim() || item,
    );
  const preferredOfferings =
    nonSensitiveOfferings.length > 0 ? nonSensitiveOfferings : input.offerings;
  const offering = firstUseful(preferredOfferings, cleanName);
  // Prefer real profile fields only — never plant weak fallbacks into seed copy.
  const audience = input.targetAudience?.trim() || null;
  const description =
    input.shortDescription?.trim() || `${cleanName} offers ${offering}.`;
  const cta = input.cta?.trim() || "Learn more";
  const role = businessType === "LOCAL_SERVICE" ? "service" : "offering";
  // Business-specific planning seeds — generation will replace copy when ready.
  // Avoid generic phrases the quality gate rejects as placeholder.
  const seed = [
    [
      "spotlight",
      "Product or service spotlight",
      "Show what makes the main offering worth noticing",
      `${offering} from ${input.name}`,
      "Introduce the core offering with a focused, on-brand visual.",
      "product-spotlight",
      9.6,
    ],
    [
      "problem",
      "Customer problem",
      "Name the problem the business is built to solve",
      audience
        ? `When ${audience} need help with ${offering}`
        : `When you need help with ${offering}`,
      "Build relevance by starting with the customer problem.",
      "bold-headline",
      8.1,
    ],
    [
      "education",
      businessType === "HOSPITALITY" ? "Signature experience" : "Educational tip",
      businessType === "HOSPITALITY"
        ? "Highlight the craft, atmosphere, and flavours that make guests visit in person (never DIY at-home recipes or tutorials)"
        : "Share useful expertise connected to the offering",
      businessType === "HOSPITALITY"
        ? `Why locals come back for ${offering}`
        : `How ${input.name} approaches ${offering}`,
      businessType === "HOSPITALITY"
        ? "Show the craft and atmosphere that makes guests choose you."
        : "Demonstrate expertise without making unsupported claims.",
      businessType === "HOSPITALITY" ? "product-spotlight" : "educational-tip",
      9.2,
    ],
    [
      "how-it-works",
      "How it works",
      `Explain how the ${role} fits into a customer's journey`,
      `How ${offering} works with ${input.name}`,
      "Reduce friction by making the next step easy to understand.",
      "process",
      8.4,
    ],
    [
      "story",
      "Brand story",
      "Share the point of view behind the brand",
      `Why ${input.name} focuses on ${offering}`,
      "Make the brand feel human and recognisable.",
      "editorial",
      7.8,
    ],
    [
      "benefit",
      "Benefit-led post",
      "Turn the business description into a customer-facing benefit",
      audience
        ? `What ${audience} get from ${offering}`
        : `What to expect from ${offering}`,
      "Connect the offer to the value customers are looking for.",
      "benefit-checklist",
      8.7,
    ],
    [
      "comparison",
      "Comparison",
      "Help customers assess alternatives without unverified comparisons",
      audience
        ? `Choosing the right ${role} for ${audience}`
        : `Choosing the right ${role}`,
      "Offer a useful decision framework, not a claim about competitors.",
      "comparison",
      7.5,
    ],
    [
      "objection",
      "Objection handling",
      "Answer a common question before it becomes a barrier",
      `Common questions about ${offering}`,
      "Build confidence with a clear, helpful answer.",
      "faq",
      7.9,
    ],
    [
      "proof",
      "Evidence-led post",
      "Point to the business's own visible detail or process",
      `How ${input.name} delivers ${offering}`,
      "Highlight real website-backed details without inventing testimonials.",
      "proof-point",
      8.0,
    ],
    [
      "promotion",
      "Promotional post",
      "Invite the customer to take the obvious next step",
      `${offering} with ${input.name}`,
      "Create a conversion-focused post grounded in the current offering.",
      "conversion",
      9.0,
    ],
    [
      "opinion",
      "Engagement post",
      "Start a useful conversation related to the brand's work",
      `What matters most when choosing ${offering}`,
      "Encourage a relevant conversation in the brand's voice.",
      "conversation",
      7.4,
    ],
    [
      "opportunity",
      "Timely opportunity",
      "Make a flexible, relevant planning slot available",
      `Next steps with ${input.name}`,
      "Reserve a contextual content moment for the next two weeks.",
      "timely",
      7.2,
    ],
  ] as const;
  // All candidates start LOCKED; FREE_PREVIEW is assigned by variety selection
  // (selectPremiumPreviewTrio) so we never hard-code the free pair blindly.
  const genericItems = seed.map<PreviewContentItem>(
    (
      [
        itemKey,
        contentPillar,
        objective,
        headline,
        rationale,
        templateKey,
        previewScore,
      ],
      index,
    ) => ({
      itemKey,
      platform: platformFor(businessType, index),
      format:
        index === 2 || index === 3 || index === 6 ? "CAROUSEL" : "IMAGE_POST",
      objective,
      contentPillar,
      topic: `${contentPillar}: ${offering}`,
      headline,
      caption: `${headline}. ${description} ${cta}.`
        .replace(/\s+/g, " ")
        .slice(0, 500),
      cta,
      rationale,
      recommendedDay: index + 1,
      templateKey,
      previewScore,
      accessState: "LOCKED" as const,
    }),
  );

  // Evidence-backed concepts outrank generic fallback angles. The fallback
  // menu remains available so a sparse site can still supply visual variety,
  // but it must never displace a stronger, cited opportunity. Seasonal
  // intelligence sits between them: curated timely concepts that outrank
  // generic seeds but never displace cited, evidence-backed opportunities.
  const allItems = [
    ...evidenceOpportunityItems({
      opportunities: input.contentOpportunities ?? [],
      businessType,
      cta,
      primaryOffer: input.primaryOffer,
    }),
    ...(input.seasonalHints?.length
      ? seasonalPreviewItems({
          hints: input.seasonalHints,
          businessType,
          cta,
          brandName: input.name,
        })
      : []),
    ...genericItems,
  ];

  const { selected, remaining } = selectPremiumPreviewTrio(
    allItems,
    businessModel,
  );
  const platformPlan = resolveOnboardingPlatformPlan({
    businessType,
    industry: input.industry,
    detectedPlatforms: input.detectedPlatforms,
  });

  // Apply intelligent platform-matched mix to the 3 free preview slots:
  // e.g. SaaS -> LinkedIn Carousel + X Post + Short Product Video;
  // Café / Restaurant / Salon -> 2 Instagram Posts + TikTok Video.
  const selectedWithReel: PreviewContentItem[] = selected.map((item, idx) => {
    const slot = platformPlan[idx];
    if (!slot) return item;
    if (slot.format === "SHORT_REEL") {
      return {
        ...item,
        platform: slot.platform,
        format: "SHORT_REEL" as const,
        templateKey: "hyperframes-branded-reel",
        rationale: slot.rationaleHint,
      };
    }
    return {
      ...item,
      platform: slot.platform,
      format: slot.format,
    };
  });
  const freeKeys = new Set(selectedWithReel.map((item) => item.itemKey));
  const items = [...selectedWithReel, ...remaining].map((item) => ({
    ...item,
    accessState: freeKeys.has(item.itemKey)
      ? ("FREE_PREVIEW" as const)
      : ("LOCKED" as const),
  }));

  return {
    businessType,
    businessModel,
    items:
      input.includeLocked === false
        ? items.filter((item) => item.accessState === "FREE_PREVIEW")
        : items,
  };
}

export function rankPreviewItems(items: PreviewContentItem[]) {
  return [...items]
    .sort((a, b) => {
      // Premium free previews first, then score.
      if (a.accessState !== b.accessState) {
        if (a.accessState === "FREE_PREVIEW") return -1;
        if (b.accessState === "FREE_PREVIEW") return 1;
      }
      return b.previewScore - a.previewScore;
    })
    .map((item, index) => ({ ...item, previewRank: index + 1 }));
}
