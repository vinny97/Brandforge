import type { BusinessModel } from "@/lib/content-intelligence/types";
import type { CreativeFormat } from "@/lib/creatives/strategy/types";
import type { PremiumPreviewRole } from "./conversion/first-week-strategy";

/**
 * One visual treatment for each free onboarding preview slot.
 * Content roles stay distinct; creative formats must also stay distinct.
 *
 * Slot formats are *preferred*, not hard requirements. When a preferred
 * real asset is missing, {@link softenPreviewSlot} switches to a safe
 * evidence-free treatment so the preview never fails or invents proof.
 */
export type PreviewVisualSlot = {
  role: PremiumPreviewRole;
  creativeFormat: CreativeFormat;
  postFormat: "IMAGE_POST" | "CAROUSEL";
  narrativeType: string;
  hookStyle: string;
  ctaType: string;
  /** Prefer real photos/screenshots for this slot. */
  preferRealAsset: boolean;
  /**
   * When false, generation must not invent product/UI/people via AI —
   * fall back to typography/process instead.
   */
  allowAiBackground: boolean;
  label: string;
};

/** Signals used to soft-resolve preferred formats at plan/render time. */
export type PreviewEvidenceSignals = {
  hasScreenshot?: boolean;
  hasProductOrServicePhoto?: boolean;
  hasBeforeAfter?: boolean;
  hasVerifiedTestimonial?: boolean;
  hasAnyApprovedAsset?: boolean;
  /** Asset ids already used by sibling free-preview posts. */
  usedAssetIds?: string[];
};

const DEFAULT_SLOTS: PreviewVisualSlot[] = [
  {
    role: "PRODUCT_SHOWCASE",
    creativeFormat: "asset_led",
    postFormat: "IMAGE_POST",
    narrativeType: "business_or_offering_spotlight",
    hookStyle: "clear_offer",
    ctaType: "learn_more",
    preferRealAsset: true,
    allowAiBackground: false,
    label: "Business or offering spotlight",
  },
  {
    role: "EDUCATIONAL_CAROUSEL",
    creativeFormat: "process",
    postFormat: "CAROUSEL",
    narrativeType: "educational_process",
    hookStyle: "practical_tip",
    ctaType: "save_or_share",
    preferRealAsset: false,
    allowAiBackground: false,
    label: "Educational or process graphic",
  },
  {
    role: "PROMO_OR_PROOF",
    creativeFormat: "typography",
    postFormat: "IMAGE_POST",
    narrativeType: "trust_benefit_or_brand_story",
    hookStyle: "trust_or_offer",
    ctaType: "get_started",
    preferRealAsset: false,
    allowAiBackground: false,
    label: "Trust, benefit or brand-story post",
  },
];

const VARIETY_BY_MODEL: Partial<Record<BusinessModel, PreviewVisualSlot[]>> = {
  saas: [
    {
      role: "PRODUCT_SHOWCASE",
      creativeFormat: "product_screenshot",
      postFormat: "IMAGE_POST",
      narrativeType: "screenshot_feature",
      hookStyle: "product_capability",
      ctaType: "see_product",
      preferRealAsset: true,
      allowAiBackground: false,
      label: "Real product screenshot",
    },
    {
      role: "EDUCATIONAL_CAROUSEL",
      creativeFormat: "checklist",
      postFormat: "CAROUSEL",
      narrativeType: "educational_tips",
      hookStyle: "how_to",
      ctaType: "learn_more",
      preferRealAsset: false,
      allowAiBackground: false,
      label: "Text-led educational carousel",
    },
    {
      role: "PROMO_OR_PROOF",
      creativeFormat: "comparison",
      postFormat: "IMAGE_POST",
      narrativeType: "feature_benefit",
      hookStyle: "compare_or_benefit",
      ctaType: "try_or_book",
      preferRealAsset: false,
      allowAiBackground: false,
      label: "Feature, comparison or benefit graphic",
    },
  ],
  ecommerce: [
    {
      role: "PRODUCT_SHOWCASE",
      creativeFormat: "asset_led",
      postFormat: "IMAGE_POST",
      narrativeType: "product_image",
      hookStyle: "product_hero",
      ctaType: "shop",
      preferRealAsset: true,
      allowAiBackground: false,
      label: "Real product image post",
    },
    {
      role: "EDUCATIONAL_CAROUSEL",
      creativeFormat: "carousel_story",
      postFormat: "CAROUSEL",
      narrativeType: "product_benefits",
      hookStyle: "benefit_stack",
      ctaType: "learn_more",
      preferRealAsset: true,
      allowAiBackground: false,
      label: "Product-benefit carousel",
    },
    {
      role: "PROMO_OR_PROOF",
      creativeFormat: "typography",
      postFormat: "IMAGE_POST",
      narrativeType: "offer_or_use_case",
      hookStyle: "offer_or_usecase",
      ctaType: "shop_now",
      preferRealAsset: false,
      allowAiBackground: true,
      label: "Offer or use-case graphic",
    },
  ],
  retail: [
    {
      role: "PRODUCT_SHOWCASE",
      creativeFormat: "asset_led",
      postFormat: "IMAGE_POST",
      narrativeType: "product_image",
      hookStyle: "product_hero",
      ctaType: "shop",
      preferRealAsset: true,
      allowAiBackground: false,
      label: "Real product image post",
    },
    {
      role: "EDUCATIONAL_CAROUSEL",
      creativeFormat: "carousel_story",
      postFormat: "CAROUSEL",
      narrativeType: "product_benefits",
      hookStyle: "benefit_stack",
      ctaType: "learn_more",
      preferRealAsset: true,
      allowAiBackground: false,
      label: "Product-benefit carousel",
    },
    {
      role: "PROMO_OR_PROOF",
      creativeFormat: "typography",
      postFormat: "IMAGE_POST",
      narrativeType: "offer_or_use_case",
      hookStyle: "offer_or_usecase",
      ctaType: "shop_now",
      preferRealAsset: false,
      allowAiBackground: true,
      label: "Offer or use-case graphic",
    },
  ],
  health_wellness: [
    {
      role: "PRODUCT_SHOWCASE",
      creativeFormat: "before_after",
      postFormat: "IMAGE_POST",
      narrativeType: "service_result",
      hookStyle: "transformation",
      ctaType: "book",
      preferRealAsset: true,
      allowAiBackground: false,
      label: "Real service or before-and-after image",
    },
    {
      role: "EDUCATIONAL_CAROUSEL",
      creativeFormat: "process",
      postFormat: "CAROUSEL",
      narrativeType: "educational_tips",
      hookStyle: "care_tips",
      ctaType: "save",
      preferRealAsset: false,
      allowAiBackground: false,
      label: "Educational tips carousel",
    },
    {
      role: "PROMO_OR_PROOF",
      // Prefer offer/trust typography; quote_proof only when evidence exists (see soften).
      creativeFormat: "typography",
      postFormat: "IMAGE_POST",
      narrativeType: "offer_or_trust",
      hookStyle: "offer_or_trust",
      ctaType: "book_now",
      preferRealAsset: false,
      allowAiBackground: false,
      label: "Offer, trust or service-benefit graphic",
    },
  ],
  hospitality: [
    {
      role: "PRODUCT_SHOWCASE",
      creativeFormat: "asset_led",
      postFormat: "IMAGE_POST",
      narrativeType: "venue_or_menu",
      hookStyle: "atmosphere",
      ctaType: "book_table",
      preferRealAsset: true,
      allowAiBackground: false,
      label: "Real venue or menu image",
    },
    {
      role: "EDUCATIONAL_CAROUSEL",
      creativeFormat: "carousel_story",
      postFormat: "CAROUSEL",
      narrativeType: "experience_story",
      hookStyle: "highlights",
      ctaType: "visit",
      preferRealAsset: true,
      allowAiBackground: false,
      label: "Experience carousel",
    },
    {
      role: "PROMO_OR_PROOF",
      creativeFormat: "typography",
      postFormat: "IMAGE_POST",
      narrativeType: "offer_or_event",
      hookStyle: "offer",
      ctaType: "book",
      preferRealAsset: false,
      allowAiBackground: true,
      label: "Offer or event graphic",
    },
  ],
  local_service: [
    {
      role: "PRODUCT_SHOWCASE",
      creativeFormat: "asset_led",
      postFormat: "IMAGE_POST",
      narrativeType: "service_in_action",
      hookStyle: "local_trust",
      ctaType: "get_quote",
      preferRealAsset: true,
      allowAiBackground: false,
      label: "Real service photo",
    },
    {
      role: "EDUCATIONAL_CAROUSEL",
      creativeFormat: "process",
      postFormat: "CAROUSEL",
      narrativeType: "how_it_works",
      hookStyle: "steps",
      ctaType: "learn_more",
      preferRealAsset: false,
      allowAiBackground: false,
      label: "How-it-works educational carousel",
    },
    {
      role: "PROMO_OR_PROOF",
      creativeFormat: "typography",
      postFormat: "IMAGE_POST",
      narrativeType: "trust_or_offer",
      hookStyle: "reassurance",
      ctaType: "call_or_book",
      preferRealAsset: false,
      allowAiBackground: false,
      label: "Trust, process or offer graphic",
    },
  ],
  professional_service: [
    {
      role: "PRODUCT_SHOWCASE",
      creativeFormat: "process",
      postFormat: "IMAGE_POST",
      narrativeType: "expertise_process",
      hookStyle: "expert_clear",
      ctaType: "book_consult",
      preferRealAsset: false,
      allowAiBackground: false,
      label: "Expertise process graphic",
    },
    {
      role: "EDUCATIONAL_CAROUSEL",
      creativeFormat: "checklist",
      postFormat: "CAROUSEL",
      narrativeType: "practical_education",
      hookStyle: "tips",
      ctaType: "save",
      preferRealAsset: false,
      allowAiBackground: false,
      label: "Educational checklist carousel",
    },
    {
      role: "PROMO_OR_PROOF",
      creativeFormat: "comparison",
      postFormat: "IMAGE_POST",
      narrativeType: "trust_comparison",
      hookStyle: "clarity",
      ctaType: "talk_to_us",
      preferRealAsset: false,
      allowAiBackground: false,
      label: "Trust or comparison graphic",
    },
  ],
  agency: [
    {
      role: "PRODUCT_SHOWCASE",
      creativeFormat: "process",
      postFormat: "IMAGE_POST",
      narrativeType: "method",
      hookStyle: "how_we_work",
      ctaType: "see_work",
      preferRealAsset: true,
      allowAiBackground: false,
      label: "Method or case visual",
    },
    {
      role: "EDUCATIONAL_CAROUSEL",
      creativeFormat: "checklist",
      postFormat: "CAROUSEL",
      narrativeType: "expert_tips",
      hookStyle: "insights",
      ctaType: "learn_more",
      preferRealAsset: false,
      allowAiBackground: false,
      label: "Expert tips carousel",
    },
    {
      role: "PROMO_OR_PROOF",
      creativeFormat: "comparison",
      postFormat: "IMAGE_POST",
      narrativeType: "proof_or_offer",
      hookStyle: "results_or_offer",
      ctaType: "start_project",
      preferRealAsset: false,
      allowAiBackground: false,
      label: "Proof or offer graphic",
    },
  ],
  // Creator / coach: media + education + brand promise (no fake social proof).
  creator: [
    {
      role: "PRODUCT_SHOWCASE",
      creativeFormat: "asset_led",
      postFormat: "IMAGE_POST",
      narrativeType: "creator_spotlight",
      hookStyle: "personality",
      ctaType: "follow_or_join",
      preferRealAsset: true,
      allowAiBackground: false,
      label: "Creator or offering spotlight",
    },
    {
      role: "EDUCATIONAL_CAROUSEL",
      creativeFormat: "checklist",
      postFormat: "CAROUSEL",
      narrativeType: "audience_tips",
      hookStyle: "tips",
      ctaType: "save",
      preferRealAsset: false,
      allowAiBackground: false,
      label: "Educational tips carousel",
    },
    {
      role: "PROMO_OR_PROOF",
      creativeFormat: "typography",
      postFormat: "IMAGE_POST",
      narrativeType: "brand_promise",
      hookStyle: "promise",
      ctaType: "join",
      preferRealAsset: false,
      allowAiBackground: false,
      label: "Brand promise or offer graphic",
    },
  ],
  // Marketplace: category benefit + education + trust (never invent listings).
  marketplace: [
    {
      role: "PRODUCT_SHOWCASE",
      creativeFormat: "asset_led",
      postFormat: "IMAGE_POST",
      narrativeType: "category_benefit",
      hookStyle: "marketplace_value",
      ctaType: "explore",
      preferRealAsset: true,
      allowAiBackground: false,
      label: "Category or marketplace benefit",
    },
    {
      role: "EDUCATIONAL_CAROUSEL",
      creativeFormat: "process",
      postFormat: "CAROUSEL",
      narrativeType: "how_it_works",
      hookStyle: "steps",
      ctaType: "learn_more",
      preferRealAsset: false,
      allowAiBackground: false,
      label: "How-it-works process carousel",
    },
    {
      role: "PROMO_OR_PROOF",
      creativeFormat: "typography",
      postFormat: "IMAGE_POST",
      narrativeType: "trust_or_brand_story",
      hookStyle: "trust",
      ctaType: "get_started",
      preferRealAsset: false,
      allowAiBackground: false,
      label: "Trust or brand-story post",
    },
  ],
  // Subscription products behave like SaaS for free preview variety.
  subscription: [
    {
      role: "PRODUCT_SHOWCASE",
      creativeFormat: "product_screenshot",
      postFormat: "IMAGE_POST",
      narrativeType: "screenshot_feature",
      hookStyle: "product_capability",
      ctaType: "see_product",
      preferRealAsset: true,
      allowAiBackground: false,
      label: "Real product screenshot",
    },
    {
      role: "EDUCATIONAL_CAROUSEL",
      creativeFormat: "checklist",
      postFormat: "CAROUSEL",
      narrativeType: "educational_tips",
      hookStyle: "how_to",
      ctaType: "learn_more",
      preferRealAsset: false,
      allowAiBackground: false,
      label: "Text-led educational carousel",
    },
    {
      role: "PROMO_OR_PROOF",
      creativeFormat: "comparison",
      postFormat: "IMAGE_POST",
      narrativeType: "feature_benefit",
      hookStyle: "compare_or_benefit",
      ctaType: "try_or_book",
      preferRealAsset: false,
      allowAiBackground: false,
      label: "Feature, comparison or benefit graphic",
    },
  ],
};

/** Formats that never require real product/UI/people imagery. */
export const EVIDENCE_FREE_FORMATS = new Set<CreativeFormat>([
  "typography",
  "process",
  "checklist",
  "comparison",
  "text_only",
]);

/**
 * Soft-resolve a preferred slot against available evidence.
 * Never invents screenshots, products, transformations, or testimonials.
 */
export function softenPreviewSlot(
  slot: PreviewVisualSlot,
  evidence: PreviewEvidenceSignals = {},
): PreviewVisualSlot {
  const format = slot.creativeFormat;

  // Testimonial / quote proof: only with a verified testimonial source.
  if (format === "quote_proof" && !evidence.hasVerifiedTestimonial) {
    return {
      ...slot,
      creativeFormat: "typography",
      narrativeType: "offer_or_trust",
      hookStyle: "reassurance",
      preferRealAsset: false,
      allowAiBackground: false,
      label: "Offer, trust or brand-promise graphic (no verified testimonial)",
    };
  }

  // Upgrade typography promo → quote_proof only when real proof exists.
  if (
    format === "typography" &&
    slot.role === "PROMO_OR_PROOF" &&
    evidence.hasVerifiedTestimonial &&
    /trust|offer|proof|testimonial/i.test(slot.narrativeType)
  ) {
    return {
      ...slot,
      creativeFormat: "quote_proof",
      narrativeType: "verified_testimonial",
      preferRealAsset: true,
      allowAiBackground: false,
      label: "Verified testimonial graphic",
    };
  }

  // SaaS screenshot preferred but missing → process / feature card.
  if (format === "product_screenshot" && !evidence.hasScreenshot) {
    return {
      ...slot,
      creativeFormat: "process",
      postFormat: slot.postFormat === "CAROUSEL" ? "CAROUSEL" : "IMAGE_POST",
      narrativeType: "workflow_or_feature_card",
      hookStyle: "how_it_works",
      preferRealAsset: false,
      allowAiBackground: false,
      label: "Workflow diagram or text-led feature card (no screenshot)",
    };
  }

  // Before/after preferred but missing → service spotlight or process.
  if (format === "before_after" && !evidence.hasBeforeAfter) {
    if (evidence.hasProductOrServicePhoto || evidence.hasAnyApprovedAsset) {
      return {
        ...slot,
        creativeFormat: "asset_led",
        narrativeType: "service_spotlight",
        hookStyle: "service_benefit",
        preferRealAsset: true,
        allowAiBackground: false,
        label: "Service spotlight using a real brand photo",
      };
    }
    return {
      ...slot,
      creativeFormat: "process",
      narrativeType: "service_benefit_or_appointment",
      hookStyle: "service_benefit",
      preferRealAsset: false,
      allowAiBackground: false,
      label: "Service benefit or appointment layout (no transformation photos)",
    };
  }

  // Product/asset-led preferred but no usable photo → category/benefit graphic.
  if (
    (format === "asset_led" || format === "carousel_story") &&
    slot.preferRealAsset &&
    !evidence.hasProductOrServicePhoto &&
    !evidence.hasAnyApprovedAsset
  ) {
    return {
      ...slot,
      creativeFormat: format === "carousel_story" ? "checklist" : "typography",
      postFormat: format === "carousel_story" ? "CAROUSEL" : "IMAGE_POST",
      narrativeType:
        format === "carousel_story"
          ? "problem_use_case"
          : "category_benefit_or_brand_story",
      preferRealAsset: false,
      allowAiBackground: false,
      label:
        format === "carousel_story"
          ? "Problem/use-case carousel (no product images)"
          : "Category benefit or brand story (no product images)",
    };
  }

  return slot;
}

/**
 * Soft-resolve a full free-preview trio, preserving unique formats.
 */
export function softenPreviewVariety(
  slots: PreviewVisualSlot[],
  evidence: PreviewEvidenceSignals = {},
): PreviewVisualSlot[] {
  const softened = slots.map((slot) => softenPreviewSlot(slot, evidence));
  return ensureUniqueFormats(softened);
}

function ensureUniqueFormats(slots: PreviewVisualSlot[]): PreviewVisualSlot[] {
  const seen = new Set<string>();
  const unique: PreviewVisualSlot[] = [];
  for (const slot of slots) {
    let format = slot.creativeFormat;
    if (seen.has(format)) {
      format =
        (["typography", "process", "checklist", "comparison"] as const).find(
          (candidate) => !seen.has(candidate),
        ) ?? slot.creativeFormat;
    }
    seen.add(format);
    unique.push(
      format === slot.creativeFormat ? slot : { ...slot, creativeFormat: format },
    );
  }
  while (unique.length < 3) {
    const fallback = DEFAULT_SLOTS[unique.length]!;
    if (!seen.has(fallback.creativeFormat)) {
      seen.add(fallback.creativeFormat);
      unique.push(fallback);
    } else {
      unique.push({
        ...fallback,
        creativeFormat: (["typography", "process", "checklist"] as const).find(
          (c) => !seen.has(c),
        ) ?? "typography",
      });
    }
  }
  return unique.slice(0, 3);
}

/**
 * Three distinct visual treatments for free onboarding previews.
 * Always returns three slots with unique creativeFormat values.
 * Pass evidence to soft-switch preferred formats when assets are missing.
 */
export function previewVisualVarietyForModel(
  businessModel?: BusinessModel | null,
  evidence?: PreviewEvidenceSignals,
): PreviewVisualSlot[] {
  const base = (
    (businessModel && VARIETY_BY_MODEL[businessModel]) ||
    DEFAULT_SLOTS
  ).slice(0, 3);
  const unique = ensureUniqueFormats(base);
  if (!evidence) return unique;
  return softenPreviewVariety(unique, evidence);
}

/**
 * Whether a creative format requires verified external/social proof.
 * Never invent star ratings, customer counts, awards, revenue, or fake quotes.
 */
export function formatRequiresVerifiedProof(format: CreativeFormat): boolean {
  return format === "quote_proof";
}

/**
 * Safe evidence-free formats when preferred real assets are unavailable.
 */
export function safeFallbackFormatsFor(format: CreativeFormat): CreativeFormat[] {
  switch (format) {
    case "product_screenshot":
    case "website_capture":
    case "screenshot_walkthrough":
      return ["process", "checklist", "comparison", "typography"];
    case "before_after":
      return ["asset_led", "process", "typography"];
    case "asset_led":
    case "carousel_story":
      return ["typography", "process", "checklist"];
    case "quote_proof":
      return ["typography", "process", "checklist", "comparison"];
    default:
      return ["typography", "process", "checklist"];
  }
}
