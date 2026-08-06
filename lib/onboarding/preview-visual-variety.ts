import type { BusinessModel } from "@/lib/content-intelligence/types";
import type { CreativeFormat } from "@/lib/creatives/strategy/types";
import type { PremiumPreviewRole } from "./conversion/first-week-strategy";

/**
 * One visual treatment for each free onboarding preview slot.
 * Content roles stay distinct; creative formats must also stay distinct.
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

const DEFAULT_SLOTS: PreviewVisualSlot[] = [
  {
    role: "PRODUCT_SHOWCASE",
    creativeFormat: "asset_led",
    postFormat: "IMAGE_POST",
    narrativeType: "product_showcase",
    hookStyle: "clear_offer",
    ctaType: "learn_more",
    preferRealAsset: true,
    allowAiBackground: false,
    label: "Real asset showcase",
  },
  {
    role: "EDUCATIONAL_CAROUSEL",
    creativeFormat: "checklist",
    postFormat: "CAROUSEL",
    narrativeType: "educational_tips",
    hookStyle: "practical_tip",
    ctaType: "save_or_share",
    preferRealAsset: false,
    allowAiBackground: false,
    label: "Text-led educational carousel",
  },
  {
    role: "PROMO_OR_PROOF",
    creativeFormat: "typography",
    postFormat: "IMAGE_POST",
    narrativeType: "brand_story",
    hookStyle: "trust_or_offer",
    ctaType: "get_started",
    preferRealAsset: false,
    allowAiBackground: true,
    label: "Text-led promo or story graphic",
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
      creativeFormat: "quote_proof",
      postFormat: "IMAGE_POST",
      narrativeType: "offer_or_testimonial",
      hookStyle: "offer_or_trust",
      ctaType: "book_now",
      preferRealAsset: false,
      allowAiBackground: false,
      label: "Offer or testimonial-style graphic",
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
      creativeFormat: "quote_proof",
      postFormat: "IMAGE_POST",
      narrativeType: "trust_or_offer",
      hookStyle: "reassurance",
      ctaType: "call_or_book",
      preferRealAsset: false,
      allowAiBackground: false,
      label: "Trust or offer graphic",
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
};

/**
 * Three distinct visual treatments for free onboarding previews.
 * Always returns three slots with unique creativeFormat values.
 */
export function previewVisualVarietyForModel(
  businessModel?: BusinessModel | null,
): PreviewVisualSlot[] {
  const slots = (
    (businessModel && VARIETY_BY_MODEL[businessModel]) ||
    DEFAULT_SLOTS
  ).slice(0, 3);
  // Guarantee unique formats even if a pack is misconfigured.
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
    unique.push({ ...slot, creativeFormat: format });
  }
  while (unique.length < 3) {
    const fallback = DEFAULT_SLOTS[unique.length]!;
    unique.push(fallback);
  }
  return unique;
}
