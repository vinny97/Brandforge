import type { BusinessModel } from "@/lib/content-intelligence/types";
import { deriveBusinessClassification } from "@/lib/content-intelligence/classification";
import type { CreativeFormat } from "@/lib/creatives/strategy/types";
import {
  selectPremiumPreviewTrio,
  type PremiumPreviewRole,
} from "./conversion/first-week-strategy";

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
  platform: "INSTAGRAM" | "LINKEDIN" | "FACEBOOK";
  format: "IMAGE_POST" | "CAROUSEL";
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
      ? [{ url: "profile://onboarding", title: "Brand profile", content: profileBlob }]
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
}): {
  businessType: PreviewBusinessType;
  businessModel: BusinessModel;
  items: PreviewContentItem[];
} {
  const businessModel = inferBusinessModelFromProfile({
    name: input.name,
    businessType: input.businessType,
    industry: input.industry,
    description: input.shortDescription,
    businessModel: input.businessModel,
  });
  const businessType = previewBusinessTypeFromModel(businessModel);
  const offering = firstUseful(input.offerings, input.name);
  // Prefer real profile fields only — never plant weak fallbacks into seed copy.
  const audience =
    input.targetAudience?.trim() ||
    (businessType === "SAAS"
      ? "teams that need a clearer workflow"
      : businessType === "LOCAL_SERVICE"
        ? "local customers nearby"
        : "customers who need this offering");
  const description =
    input.shortDescription?.trim() ||
    `${input.name} helps ${audience} with ${offering}.`;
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
      `When ${audience} need help with ${offering}`,
      "Build relevance by starting with the customer problem.",
      "bold-headline",
      8.1,
    ],
    [
      "education",
      "Educational tip",
      "Share useful expertise connected to the offering",
      `How ${input.name} approaches ${offering}`,
      "Demonstrate expertise without making unsupported claims.",
      "educational-tip",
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
      `What ${audience} get from ${offering}`,
      "Connect the offer to the value customers are looking for.",
      "benefit-checklist",
      8.7,
    ],
    [
      "comparison",
      "Comparison",
      "Help customers assess alternatives without unverified comparisons",
      `Choosing the right ${role} for ${audience}`,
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
  const allItems = seed.map<PreviewContentItem>(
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

  const { selected, remaining } = selectPremiumPreviewTrio(
    allItems,
    businessModel,
  );
  const freeKeys = new Set(selected.map((item) => item.itemKey));
  const items = [...selected, ...remaining].map((item) => ({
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
