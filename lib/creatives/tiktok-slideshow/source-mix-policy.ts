import type { CreativeSourceCandidate } from "@/lib/creatives/sources";

export type TikTokSlideSourceUsage = {
  sourceId?: string;
  sourceType: CreativeSourceCandidate["type"];
  compositionKey?: string;
};

function clamp(value: number) {
  return Math.min(1, Math.max(0, value));
}

export function applyTikTokSlideSourceMixPenalties(input: {
  candidates: CreativeSourceCandidate[];
  existing: TikTokSlideSourceUsage[];
  allowRepeatedScreenshots?: boolean;
}) {
  return input.candidates.map((candidate) => {
    const sameAssetUses = candidate.id
      ? input.existing.filter((usage) => usage.sourceId === candidate.id).length
      : 0;
    const sameTypeUses = input.existing.filter(
      (usage) => usage.sourceType === candidate.type,
    ).length;
    const compositionKey =
      typeof candidate.metadata?.compositionKey === "string"
        ? candidate.metadata.compositionKey
        : undefined;
    const sameCompositionUses = compositionKey
      ? input.existing.filter(
          (usage) => usage.compositionKey === compositionKey,
        ).length
      : 0;
    const screenshotRepeatAllowed =
      input.allowRepeatedScreenshots &&
      [
        "uploaded_screenshot",
        "approved_website_capture",
        "product_screenshot",
        "website_capture",
      ].includes(candidate.type);
    const assetPenalty = screenshotRepeatAllowed ? 0.12 : 0.42;
    const typePenalty = Math.max(0, sameTypeUses - 1) * 0.08;
    const compositionPenalty = sameCompositionUses * 0.22;
    return {
      ...candidate,
      relevance: clamp(candidate.relevance - sameAssetUses * assetPenalty),
      freshness: clamp(candidate.freshness - sameAssetUses * 0.35),
      formatFit: clamp(candidate.formatFit - typePenalty),
      brandFit: clamp(candidate.brandFit - compositionPenalty),
      metadata: {
        ...candidate.metadata,
        slideshowMixPenalty: {
          sameAssetUses,
          sameTypeUses,
          sameCompositionUses,
          repeatedScreenshotAllowed: Boolean(screenshotRepeatAllowed),
        },
      },
    };
  });
}
