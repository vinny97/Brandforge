import type {
  CreativeImageAnalysis,
  CreativePlacementDecision,
  CreativeProtectedRegion,
  CreativeTextPosition,
} from "./types";

type Rect = { x: number; y: number; width: number; height: number };

const TEXT_ZONES: Record<CreativeTextPosition, Rect> = {
  "top-left": { x: 0.055, y: 0.05, width: 0.68, height: 0.34 },
  "top-right": { x: 0.265, y: 0.05, width: 0.68, height: 0.34 },
  center: { x: 0.12, y: 0.3, width: 0.76, height: 0.4 },
  "bottom-left": { x: 0.055, y: 0.61, width: 0.68, height: 0.34 },
  "bottom-right": { x: 0.265, y: 0.61, width: 0.68, height: 0.34 },
};

function intersectionRatio(a: Rect, b: Rect) {
  const left = Math.max(a.x, b.x);
  const top = Math.max(a.y, b.y);
  const right = Math.min(a.x + a.width, b.x + b.width);
  const bottom = Math.min(a.y + a.height, b.y + b.height);
  if (right <= left || bottom <= top) return 0;
  return ((right - left) * (bottom - top)) / (a.width * a.height);
}

function localRegion(
  analysis: CreativeImageAnalysis,
  position: CreativeTextPosition,
) {
  if (position === "center") {
    return {
      luminance: analysis.averageLuminance,
      quietScore:
        analysis.regions.reduce((sum, region) => sum + region.quietScore, 0) /
        analysis.regions.length,
    };
  }
  return analysis.regions.find((region) => region.position === position)!;
}

/**
 * Select copy placement from measured image quietness while treating supplied
 * face/product/interface boxes as hard evidence that copy must move elsewhere.
 */
export function resolveSafeTextPlacement(input: {
  analysis: CreativeImageAnalysis;
  protectedRegions?: CreativeProtectedRegion[];
  preferredPosition?: CreativeTextPosition;
  allowCenter?: boolean;
}): CreativePlacementDecision {
  const protectedRegions = [
    ...input.analysis.estimatedProtectedRegions.filter(
      (region) => (region.confidence ?? 1) >= 0.45,
    ),
    ...(input.protectedRegions ?? []),
  ];
  const positions: CreativeTextPosition[] = [
    "top-left",
    "top-right",
    "bottom-left",
    "bottom-right",
    ...(input.allowCenter ? (["center"] as const) : []),
  ];
  const ranked = positions
    .map((position) => {
      const region = localRegion(input.analysis, position);
      const collisionRatio = protectedRegions.reduce(
        (maximum, protectedRegion) =>
          Math.max(
            maximum,
            intersectionRatio(TEXT_ZONES[position], protectedRegion),
          ),
        0,
      );
      const preference =
        position ===
        (input.preferredPosition ?? input.analysis.suggestedTextPosition)
          ? 0.12
          : 0;
      const centerPenalty = position === "center" ? 0.14 : 0;
      return {
        position,
        luminance: region.luminance,
        collisionRatio,
        score:
          region.quietScore + preference - collisionRatio * 4 - centerPenalty,
      };
    })
    .sort((a, b) => b.score - a.score);
  const best = ranked[0];
  const safe = best.collisionRatio <= 0.08;
  const textColor = best.luminance < 0.58 ? "light" : "dark";
  const contrastGap = Math.abs(best.luminance - 0.5);
  return {
    safe,
    position: safe ? best.position : null,
    textColor,
    contrastTreatment:
      contrastGap < 0.26
        ? textColor === "light"
          ? "dark-gradient"
          : "light-gradient"
        : "none",
    collisionRatio: best.collisionRatio,
    ...(safe ? {} : { fallbackTemplateId: "photo-only-01" as const }),
  };
}
