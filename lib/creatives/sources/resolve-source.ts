import {
  canUseAiSupportingVisual,
  evidenceRequirementForStrategy,
} from "@/lib/creatives/strategy/evidence-policy";
import type {
  CreativeFormat,
  CreativeStrategy,
} from "@/lib/creatives/strategy/types";
import type {
  CreativeSourceResolution,
  CreativeSourceCandidate,
  CreativeSourceType,
  ResolvedCreativeSource,
} from "./types";

const priority: Record<CreativeFormat, CreativeSourceType[]> = {
  asset_led: [
    "customer_upload",
    "approved_website_asset",
    "asset_variation",
    "brand_asset",
    "licensed_stock",
  ],
  product_screenshot: [
    "product_screenshot",
    "uploaded_screenshot",
    "website_capture",
    "approved_website_capture",
  ],
  website_capture: ["website_capture", "approved_website_capture"],
  screenshot_walkthrough: [
    "product_screenshot",
    "uploaded_screenshot",
    "website_capture",
    "approved_website_capture",
  ],
  comparison: [
    "customer_upload",
    "approved_website_asset",
    "asset_variation",
    "brand_asset",
    "uploaded_screenshot",
    "structured_visual",
    "licensed_stock",
    "ai_supporting_visual",
  ],
  before_after: [
    "customer_upload",
    "approved_website_asset",
    "asset_variation",
    "brand_asset",
    "uploaded_screenshot",
    "structured_visual",
    "ai_supporting_visual",
  ],
  checklist: ["structured_visual"],
  process: ["structured_visual"],
  data_visual: ["structured_visual"],
  quote_proof: ["customer_upload", "approved_website_asset", "brand_asset"],
  carousel_story: [
    "customer_upload",
    "approved_website_asset",
    "asset_variation",
    "brand_asset",
    "uploaded_screenshot",
    "structured_visual",
    "licensed_stock",
    "ai_supporting_visual",
  ],
  ai_supporting_visual: ["ai_supporting_visual"],
  typography: ["typography"],
  text_only: ["none"],
};
export function scoreCreativeSource(candidate: CreativeSourceCandidate) {
  const policyScore = (
    candidate.metadata?.visualPreferencePolicy as
      | { weightedScore?: unknown }
      | undefined
  )?.weightedScore;
  if (typeof policyScore === "number" && Number.isFinite(policyScore))
    return Math.min(1, Math.max(0, policyScore));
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

export function resolveCreativeSources(input: {
  strategy: CreativeStrategy;
  candidates: CreativeSourceCandidate[];
  minimumScore?: number;
  originalRequestedFormat?: CreativeFormat;
  allowTextOnly?: boolean;
}): CreativeSourceResolution {
  const minimum = input.minimumScore ?? 0.68;
  const evidence = evidenceRequirementForStrategy(input.strategy);
  const originalRequestedFormat =
    input.originalRequestedFormat ?? input.strategy.creativeFormat;
  // Allow typography/text_only when they are the primary format OR an explicit
  // fallback (e.g. missing screenshot / no verified testimonial).
  const explicitFallbacks = new Set(input.strategy.fallbackFormats);
  const formatOrder = [
    input.strategy.creativeFormat,
    ...input.strategy.fallbackFormats,
  ].filter(
    (format, index, values) =>
      values.indexOf(format) === index &&
      (format !== "typography" ||
        input.strategy.creativeFormat === "typography" ||
        explicitFallbacks.has("typography")) &&
      (format !== "text_only" ||
        input.strategy.creativeFormat === "text_only" ||
        input.allowTextOnly === true ||
        explicitFallbacks.has("text_only")),
  );
  const ranked = [...input.candidates].sort(
    (a, b) =>
      scoreCreativeSource(b) - scoreCreativeSource(a) ||
      (a.id ?? a.type).localeCompare(b.id ?? b.type),
  );
  const rejectedCandidates: CreativeSourceResolution["rejectedCandidates"] = [];
  let selected: CreativeSourceCandidate | undefined;
  let selectedFormat = input.strategy.creativeFormat;

  for (const format of formatOrder) {
    const preferredTypes = priority[format];
    for (const candidate of ranked.filter((item) =>
      preferredTypes.includes(item.type),
    )) {
      if (
        candidate.type === "ai_supporting_visual" &&
        !canUseAiSupportingVisual({
          ...input.strategy,
          creativeFormat: format,
        })
      ) {
        rejectedCandidates.push({
          candidate,
          reason: "ai_visual_not_permitted",
        });
        continue;
      }
      if (candidate.policyRejectionReason) {
        rejectedCandidates.push({ candidate, reason: "policy_rejected" });
        continue;
      }
      if (scoreCreativeSource(candidate) < minimum) {
        rejectedCandidates.push({
          candidate,
          reason: "below_minimum_score",
        });
        continue;
      }
      if (evidence !== "none" && candidate.evidenceFit < minimum) {
        rejectedCandidates.push({
          candidate,
          reason: "evidence_requirement_not_met",
        });
        continue;
      }
      selected = candidate;
      selectedFormat = format;
      break;
    }
    if (selected) break;
  }

  const consideredTypes = new Set(
    formatOrder.flatMap((format) => priority[format]),
  );
  for (const candidate of ranked) {
    if (candidate === selected) continue;
    if (rejectedCandidates.some((item) => item.candidate === candidate))
      continue;
    rejectedCandidates.push({
      candidate,
      reason: consideredTypes.has(candidate.type)
        ? "lower_ranked_candidate"
        : "source_type_not_preferred",
    });
  }

  const fallbackApplied = Boolean(
    selected && selectedFormat !== input.strategy.creativeFormat,
  );
  const requiresUserInput = !selected;

  return {
    selectedSources: selected ? [selected] : [],
    candidates: ranked,
    rejectedCandidates,
    selectedFormat,
    originalRequestedFormat,
    fallbackApplied,
    fallbackReason: fallbackApplied ? "preferred_asset_unavailable" : undefined,
    requiresApproval:
      evidence !== "none" || input.strategy.aiGeneration.allowed,
    requiresUserInput,
  };
}

export function resolveCreativeSource(input: {
  strategy: CreativeStrategy;
  candidates: CreativeSourceCandidate[];
  minimumScore?: number;
}): ResolvedCreativeSource {
  const resolution = resolveCreativeSources(input);
  const source = resolution.selectedSources[0] ?? null;
  const fallback = resolution.fallbackApplied
    ? resolution.selectedFormat
    : source
      ? null
      : (input.strategy.fallbackFormats.find(
          (format) =>
            format !== "typography" ||
            input.strategy.creativeFormat === "typography",
        ) ?? null);
  return {
    source,
    fallbackFormat: fallback,
    requiresUserInput: resolution.requiresUserInput,
    reason: source
      ? "SOURCE_SELECTED"
      : fallback
        ? "STRATEGY_FALLBACK_REQUIRED"
        : "EVIDENCE_REQUIRED",
    strategy: input.strategy,
  };
}
