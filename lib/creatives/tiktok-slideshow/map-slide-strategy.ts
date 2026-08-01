import { formatFallbacks } from "@/lib/creatives/strategy/format-policy";
import type {
  ContentGoal,
  CreativeFormat,
  CreativeStrategy,
  EvidenceType,
  PreferredAssetType,
} from "@/lib/creatives/strategy/types";
import type {
  TikTokSlideshowSlideStrategy,
  TikTokSlideshowStrategy,
  TikTokSlideSourceType,
} from "./types";

function contentGoalForSlide(slide: TikTokSlideshowSlideStrategy): ContentGoal {
  if (slide.role === "cta") return "convert";
  if (slide.role === "proof") return "build_trust";
  if (slide.role === "demonstration") return "demonstrate";
  return "educate";
}

function formatForSource(source: TikTokSlideSourceType): CreativeFormat {
  if (source === "product_screenshot") return "product_screenshot";
  if (source === "website_capture") return "website_capture";
  if (source === "structured_visual") return "checklist";
  if (source === "riverflow_supporting_visual") return "ai_supporting_visual";
  if (source === "typography") return "typography";
  return "asset_led";
}

function assetTypeForSource(
  source: TikTokSlideSourceType,
): PreferredAssetType | undefined {
  if (source === "product_screenshot") return "app_screenshot";
  if (source === "website_capture") return "website_capture";
  if (source === "brand_asset") return "product_photo";
  return undefined;
}

function evidenceTypeForSlide(
  slide: TikTokSlideshowSlideStrategy,
): EvidenceType {
  if (slide.role === "demonstration") return "product_interface";
  if (slide.role === "proof") return "business_result";
  return "product_feature";
}

export function mapTikTokSlideToCreativeStrategy(input: {
  slideshow: TikTokSlideshowStrategy;
  slide: TikTokSlideshowSlideStrategy;
}): CreativeStrategy {
  const fallbackFormats = [
    ...input.slide.preferredSourceTypes.map(formatForSource),
    ...formatFallbacks[input.slide.creativeFormat],
  ].filter(
    (format, index, formats) =>
      format !== input.slide.creativeFormat &&
      formats.indexOf(format) === index &&
      (format !== "typography" || input.slide.role === "cta"),
  );
  const requiredEvidence = input.slide.requiredEvidence.map((evidence) => ({
    type: evidenceTypeForSlide(input.slide),
    description: evidence.description,
    sourceRequired: evidence.sourceRequired,
  }));
  const aiAllowed =
    requiredEvidence.every((evidence) => !evidence.sourceRequired) &&
    input.slide.preferredSourceTypes.includes("riverflow_supporting_visual");
  return {
    version: 1,
    contentGoal: contentGoalForSlide(input.slide),
    creativeFormat: input.slide.creativeFormat,
    contentPillar: `TikTok Slideshow: ${input.slideshow.narrativeType.replaceAll("_", " ")}`,
    visualSubject: input.slide.message,
    visualConcept: input.slide.visualIntent,
    platformReasoning:
      "This slide is composed for a vertical TikTok photo-mode story.",
    formatReasoning: `Slide ${input.slide.index + 1} uses ${input.slide.creativeFormat} for its ${input.slide.role} role.`,
    preferredAssetTypes: input.slide.preferredSourceTypes.flatMap((source) => {
      const assetType = assetTypeForSource(source);
      return assetType ? [assetType] : [];
    }),
    requiredEvidence,
    factualClaims: [],
    aiGeneration: {
      allowed: aiAllowed,
      role: aiAllowed ? "illustration" : "none",
      restrictions: [
        "Do not generate logos, words, letters, numbers or watermarks.",
        "Do not present generated imagery as product, customer or results evidence.",
        "Do not invent interfaces, screenshots, testimonials, statistics or exact products.",
      ],
    },
    layoutRequirements: {
      assetCountMin: input.slide.creativeFormat === "typography" ? 0 : 1,
      assetCountMax: 1,
      requiresHeadline: true,
      requiresBody: false,
      requiresCta: input.slide.role === "cta",
      requiresAnnotations: input.slide.role === "demonstration",
      preferredSlideCount: input.slideshow.slideCount,
    },
    fallbackFormats,
    confidence: 0.9,
  };
}
