import type { CreativeContext, TemplateBusinessType } from "./contract";

export const CREATIVE_PRESENTATION_STRATEGIES = [
  "PHOTO_ONLY",
  "MINIMAL_BRANDED_PHOTO",
  "ORGANIC_TEMPLATE",
  "CAROUSEL_TEMPLATE",
  "BEFORE_AFTER",
  "TYPOGRAPHY_TEMPLATE",
  "PROMOTIONAL_TEMPLATE",
  "AI_SUPPORTING_VISUAL",
  "AI_REFERENCE_CREATIVE",
  "AI_FULL_VISUAL",
  "TEXT_ONLY_SOCIAL",
] as const;
export type CreativePresentationStrategy =
  (typeof CREATIVE_PRESENTATION_STRATEGIES)[number];

export type PresentationStrategyInput = {
  requestedContext?: CreativeContext;
  businessType?: TemplateBusinessType;
  hasRealAsset: boolean;
  hasVerifiedBeforeAfterPair?: boolean;
  isCarousel?: boolean;
  hasPromotionEvidence?: boolean;
  allowsAiSupportingVisual?: boolean;
};

/** Organic, real-asset content is the safe default for normal social plans. */
export function resolvePresentationStrategy(input: PresentationStrategyInput): {
  creativeContext: CreativeContext;
  strategy: CreativePresentationStrategy;
} {
  const creativeContext = input.requestedContext ?? "ORGANIC_SOCIAL";
  if (creativeContext === "PAID_AD")
    return { creativeContext, strategy: "PROMOTIONAL_TEMPLATE" };
  if (creativeContext === "PROMOTIONAL_SOCIAL" && input.hasPromotionEvidence)
    return { creativeContext, strategy: "PROMOTIONAL_TEMPLATE" };
  if (input.hasVerifiedBeforeAfterPair)
    return { creativeContext: "ORGANIC_SOCIAL", strategy: "ORGANIC_TEMPLATE" };
  if (input.hasRealAsset)
    return { creativeContext: "ORGANIC_SOCIAL", strategy: "PHOTO_ONLY" };
  if (input.isCarousel)
    return { creativeContext: "ORGANIC_SOCIAL", strategy: "CAROUSEL_TEMPLATE" };
  if (input.allowsAiSupportingVisual)
    return {
      creativeContext: "ORGANIC_SOCIAL",
      strategy: "AI_SUPPORTING_VISUAL",
    };
  return { creativeContext: "ORGANIC_SOCIAL", strategy: "TEXT_ONLY_SOCIAL" };
}
