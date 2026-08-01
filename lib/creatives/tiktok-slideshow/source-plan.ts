import type { SlideshowVisualPreference } from "@/lib/creatives/settings";
import type {
  VisualEvidenceRequirement,
  VisualPreferenceSourceType,
} from "@/lib/creatives/sources/visual-preference-policy";
import type { TikTokSlideshowStrategy } from "./types";

export type SlideshowSourcePlan = {
  effectivePreference: SlideshowVisualPreference;
  targetMix: {
    realBusinessSources: number;
    structuredVisuals: number;
    licensedStock: number;
    aiSupportingVisuals: number;
    intentionalTypography: number;
  };
  slideAssignments: Array<{
    slideIndex: number;
    preferredSourceTypes: VisualPreferenceSourceType[];
    evidenceRequired: boolean;
    evidenceRequirement: VisualEvidenceRequirement;
  }>;
  requiresMoreAssets: boolean;
  blockedEvidenceSlides: number[];
  assetGuidance: string | null;
};

function evidenceRequirement(
  slide: TikTokSlideshowStrategy["slides"][number],
): VisualEvidenceRequirement {
  if (!slide.requiredEvidence.some((item) => item.sourceRequired))
    return "none";
  const value = slide.requiredEvidence.map((item) => item.type).join(" ");
  if (/interface|screenshot/.test(value)) return "product_interface";
  if (/result|statistic|proof/.test(value)) return "business_result";
  if (/testimonial|review/.test(value)) return "testimonial";
  if (/customer/.test(value)) return "customer_identity";
  if (/price|offer/.test(value)) return "price_or_offer";
  if (/location/.test(value)) return "location_claim";
  return slide.role === "demonstration" ? "product_feature" : "case_study";
}

function targetMix(input: {
  preference: SlideshowVisualPreference;
  slideCount: number;
  stockAllowed: boolean;
  aiAllowed: boolean;
}) {
  const count = input.slideCount;
  let realBusinessSources: number;
  let structuredVisuals: number;
  let licensedStock: number;
  if (input.preference === "real_assets") {
    realBusinessSources = Math.max(2, Math.round(count * 0.62));
    structuredVisuals = Math.max(1, Math.round(count * 0.22));
    licensedStock = 0;
  } else if (input.preference === "balanced") {
    realBusinessSources = Math.max(2, Math.round(count * 0.42));
    structuredVisuals = Math.max(1, Math.round(count * 0.22));
    licensedStock = Math.max(1, Math.round(count * 0.2));
  } else {
    realBusinessSources = Math.max(1, Math.round(count * 0.25));
    structuredVisuals = Math.max(1, Math.round(count * 0.23));
    licensedStock = Math.max(1, Math.round(count * 0.38));
  }
  if (!input.stockAllowed) {
    structuredVisuals += licensedStock;
    licensedStock = 0;
  }
  let aiSupportingVisuals =
    input.aiAllowed && input.preference !== "real_assets" ? 1 : 0;
  if (aiSupportingVisuals && licensedStock > 1) licensedStock -= 1;
  let intentionalTypography = Math.max(
    0,
    count -
      realBusinessSources -
      structuredVisuals -
      licensedStock -
      aiSupportingVisuals,
  );
  intentionalTypography = Math.min(1, intentionalTypography);
  while (
    realBusinessSources +
      structuredVisuals +
      licensedStock +
      aiSupportingVisuals +
      intentionalTypography >
    count
  ) {
    if (licensedStock > 0 && input.preference !== "general_images")
      licensedStock -= 1;
    else if (structuredVisuals > 1) structuredVisuals -= 1;
    else if (realBusinessSources > 1) realBusinessSources -= 1;
    else if (aiSupportingVisuals) aiSupportingVisuals -= 1;
    else break;
  }
  while (
    realBusinessSources +
      structuredVisuals +
      licensedStock +
      aiSupportingVisuals +
      intentionalTypography <
    count
  )
    structuredVisuals += 1;
  return {
    realBusinessSources,
    structuredVisuals,
    licensedStock,
    aiSupportingVisuals,
    intentionalTypography,
  };
}

const realSources: VisualPreferenceSourceType[] = [
  "customer_upload",
  "approved_website_asset",
  "product_screenshot",
  "website_capture",
  "asset_variation",
];

function supportingOrder(input: {
  preference: SlideshowVisualPreference;
  role: TikTokSlideshowStrategy["slides"][number]["role"];
  stockAllowed: boolean;
  aiAllowed: boolean;
}) {
  const support: VisualPreferenceSourceType[] = [];
  if (input.role === "cta") support.push("typography");
  if (
    input.stockAllowed &&
    input.preference !== "real_assets" &&
    ["hook", "problem", "agitation"].includes(input.role)
  )
    support.push("licensed_stock");
  if (input.role === "insight" || input.role === "solution")
    support.push("structured_visual");
  support.push(...realSources);
  if (input.stockAllowed && input.preference !== "real_assets")
    support.push("licensed_stock");
  if (input.aiAllowed) support.push("ai_supporting_visual");
  support.push("structured_visual", "typography");
  return support.filter(
    (source, index, sources) => sources.indexOf(source) === index,
  );
}

export function createSlideshowSourcePlan(input: {
  strategy: TikTokSlideshowStrategy;
  effectivePreference: SlideshowVisualPreference;
  stockAllowed: boolean;
  aiAllowed: boolean;
  approvedRealAssetCount: number;
  screenshotAvailable?: boolean;
}): SlideshowSourcePlan {
  const mix = targetMix({
    preference: input.effectivePreference,
    slideCount: input.strategy.slideCount,
    stockAllowed: input.stockAllowed,
    aiAllowed: input.aiAllowed,
  });
  const blockedEvidenceSlides: number[] = [];
  const slideAssignments = input.strategy.slides.map((slide) => {
    const requirement = evidenceRequirement(slide);
    const evidenceRequired = requirement !== "none";
    if (
      evidenceRequired &&
      (input.approvedRealAssetCount === 0 ||
        (requirement === "product_interface" && !input.screenshotAvailable))
    )
      blockedEvidenceSlides.push(slide.index);
    return {
      slideIndex: slide.index,
      preferredSourceTypes: evidenceRequired
        ? requirement === "product_interface" ||
          requirement === "product_feature"
          ? ([
              "product_screenshot",
              "website_capture",
              "customer_upload",
              "approved_website_asset",
              "asset_variation",
            ] satisfies VisualPreferenceSourceType[])
          : realSources
        : supportingOrder({
            preference: input.effectivePreference,
            role: slide.role,
            stockAllowed: input.stockAllowed,
            aiAllowed: input.aiAllowed,
          }),
      evidenceRequired,
      evidenceRequirement: requirement,
    };
  });
  const requiresMoreAssets =
    input.effectivePreference === "real_assets" &&
    input.approvedRealAssetCount < Math.min(3, mix.realBusinessSources);
  return {
    effectivePreference: input.effectivePreference,
    targetMix: {
      ...mix,
      licensedStock: mix.licensedStock,
      aiSupportingVisuals: input.aiAllowed ? mix.aiSupportingVisuals : 0,
    },
    slideAssignments,
    requiresMoreAssets,
    blockedEvidenceSlides,
    assetGuidance:
      blockedEvidenceSlides.length > 0
        ? "Add or approve genuine evidence for the blocked product or proof slides. Supporting images cannot replace it."
        : requiresMoreAssets
          ? "Upload 3–5 more genuine business images for a stronger real-assets slideshow."
          : null,
  };
}
