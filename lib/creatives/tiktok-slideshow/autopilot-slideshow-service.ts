import {
  isValidTikTokSlideshowTemplateId,
  TIKTOK_SLIDESHOW_TEMPLATES,
} from "./templates";

const AUTOPILOT_ROTATION_TEMPLATE_IDS = [
  "hook-listicle",
  "problem-solution",
  "pov-storytime",
  "product-walkthrough",
  "myth-vs-reality",
  "before-after",
] as const;

export function resolveAutopilotTikTokSlideshowsPerWeek(input: {
  postsPerWeek: number;
  contentPreferences?: unknown;
}): number {
  const postsPerWeek = Math.max(1, Math.min(7, input.postsPerWeek));
  const prefs =
    input.contentPreferences && typeof input.contentPreferences === "object"
      ? (input.contentPreferences as Record<string, unknown>)
      : {};
  const raw = prefs.tiktokSlideshowsPerWeek;
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return Math.max(0, Math.min(3, postsPerWeek, Math.round(raw)));
  }
  // Default: mix 1 TikTok slideshow into weekly plans with 2+ posts/week.
  return postsPerWeek >= 2 ? 1 : 0;
}

export function selectTikTokSlideshowSlotIndices(input: {
  totalNewSlots: number;
  slideshowsToSchedule: number;
  excludedIndices?: ReadonlySet<number>;
}): Set<number> {
  const result = new Set<number>();
  const { totalNewSlots, slideshowsToSchedule, excludedIndices } = input;
  if (totalNewSlots <= 0 || slideshowsToSchedule <= 0) return result;

  const preferred = Array.from({ length: totalNewSlots }, (_, i) => i).filter(
    (idx) => !excludedIndices?.has(idx),
  );
  const candidates =
    preferred.length >= slideshowsToSchedule
      ? preferred
      : [
          ...preferred,
          ...Array.from({ length: totalNewSlots }, (_, i) => i).filter((idx) =>
            excludedIndices?.has(idx),
          ),
        ];

  const count = Math.min(candidates.length, slideshowsToSchedule);
  for (let i = 0; i < count; i += 1) {
    const pos = Math.min(
      candidates.length - 1,
      Math.floor(((i + 0.5) * candidates.length) / count),
    );
    result.add(candidates[pos]!);
  }
  return result;
}

export function resolveAutopilotTikTokSlideshowTemplateId(input: {
  contentPreferences?: unknown;
  evidenceType?: string | null;
  narrativeType?: string | null;
  slotIndex?: number;
}): string {
  const prefs =
    input.contentPreferences && typeof input.contentPreferences === "object"
      ? (input.contentPreferences as Record<string, unknown>)
      : {};
  const configured = prefs.tiktokSlideshowTemplateId;
  if (
    typeof configured === "string" &&
    configured !== "auto" &&
    isValidTikTokSlideshowTemplateId(configured)
  ) {
    return configured;
  }

  const evidenceType = (input.evidenceType ?? "").toUpperCase();
  const narrative = (input.narrativeType ?? "").toLowerCase();
  if (evidenceType === "PRODUCT" || evidenceType === "SERVICE") {
    return "product-walkthrough";
  }
  if (narrative.includes("before") || narrative.includes("after")) {
    return "before-after";
  }
  if (narrative.includes("tip") || narrative.includes("list")) {
    return "hook-listicle";
  }
  if (narrative.includes("contrarian") || narrative.includes("myth")) {
    return "myth-vs-reality";
  }
  const index = Math.abs(input.slotIndex ?? 0);
  return (
    AUTOPILOT_ROTATION_TEMPLATE_IDS[
      index % AUTOPILOT_ROTATION_TEMPLATE_IDS.length
    ] ?? TIKTOK_SLIDESHOW_TEMPLATES[0]!.id
  );
}
