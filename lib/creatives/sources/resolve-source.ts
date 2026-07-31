import {
  canUseAiSupportingVisual,
  evidenceRequirementForStrategy,
} from "@/lib/creatives/strategy/evidence-policy";
import type {
  CreativeFormat,
  CreativeStrategy,
} from "@/lib/creatives/strategy/types";
import type {
  CreativeSourceCandidate,
  CreativeSourceType,
  ResolvedCreativeSource,
} from "./types";

const priority: Record<CreativeFormat, CreativeSourceType[]> = {
  asset_led: ["brand_asset"],
  product_screenshot: ["uploaded_screenshot", "approved_website_capture"],
  website_capture: ["approved_website_capture"],
  screenshot_walkthrough: ["uploaded_screenshot", "approved_website_capture"],
  comparison: [
    "brand_asset",
    "uploaded_screenshot",
    "structured_visual",
    "ai_supporting_visual",
  ],
  before_after: [
    "brand_asset",
    "uploaded_screenshot",
    "structured_visual",
    "ai_supporting_visual",
  ],
  checklist: ["structured_visual"],
  process: ["structured_visual"],
  data_visual: ["structured_visual"],
  quote_proof: ["brand_asset"],
  carousel_story: [
    "brand_asset",
    "uploaded_screenshot",
    "structured_visual",
    "ai_supporting_visual",
  ],
  ai_supporting_visual: ["ai_supporting_visual"],
  typography: ["typography"],
  text_only: ["none"],
};
export function scoreCreativeSource(candidate: CreativeSourceCandidate) {
  return (
    candidate.relevance * 0.28 +
    candidate.quality * 0.18 +
    candidate.formatFit * 0.16 +
    candidate.aspectRatioFit * 0.08 +
    candidate.evidenceFit * 0.15 +
    candidate.freshness * 0.08 +
    candidate.brandFit * 0.07
  );
}
export function resolveCreativeSource(input: {
  strategy: CreativeStrategy;
  candidates: CreativeSourceCandidate[];
  minimumScore?: number;
}): ResolvedCreativeSource {
  const minimum = input.minimumScore ?? 0.68;
  const evidence = evidenceRequirementForStrategy(input.strategy);
  for (const type of priority[input.strategy.creativeFormat]) {
    if (
      type === "ai_supporting_visual" &&
      !canUseAiSupportingVisual(input.strategy)
    )
      continue;
    const candidate = input.candidates
      .filter((item) => item.type === type)
      .sort((a, b) => scoreCreativeSource(b) - scoreCreativeSource(a))[0];
    if (
      candidate &&
      scoreCreativeSource(candidate) >= minimum &&
      (evidence === "none" || candidate.evidenceFit >= minimum)
    )
      return {
        source: candidate,
        fallbackFormat: null,
        requiresUserInput: false,
        reason: "SOURCE_SELECTED",
        strategy: input.strategy,
      };
  }
  const fallback =
    input.strategy.fallbackFormats.find(
      (format) =>
        format !== "typography" ||
        input.strategy.creativeFormat === "typography",
    ) ?? null;
  return {
    source: null,
    fallbackFormat: fallback,
    requiresUserInput: evidence !== "none" && !fallback,
    reason: fallback ? "STRATEGY_FALLBACK_REQUIRED" : "EVIDENCE_REQUIRED",
    strategy: input.strategy,
  };
}
