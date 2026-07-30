export const CREDIT_COSTS = {
  CAPTION_GENERATION: 1,
  CONTENT_IDEA: 1,
  HOOK_VARIATIONS: 1,
  HASHTAGS: 1,
  IMAGE_GENERATION: 1,
  IMAGE_REGENERATION: 1,
  SINGLE_IMAGE_POST: 2,
  CAROUSEL_GENERATION: 5,
  CAROUSEL_SLIDE_REGENERATION: 1,
  CONTENT_PLAN: 5,
  SHORT_VIDEO: 10,
  VIDEO_VARIATION: 5,
  AI_VIDEO_STANDARD_CLIP: 10,
  AI_VIDEO_STANDARD_REEL: 20,
  AI_VIDEO_BETTER_CLIP: 20,
  AI_VIDEO_BETTER_REEL: 35,
  LOCALIZED_IMAGE_EDIT: 2,
} as const;

export type CreditAction = keyof typeof CREDIT_COSTS;

export function creditCost(action: CreditAction) {
  return CREDIT_COSTS[action];
}

export function creativeModeCreditAction(
  mode:
    | "INITIAL"
    | "EDIT"
    | "REGENERATE_COPY"
    | "REGENERATE_VISUAL"
    | "REGENERATE_ALL"
    | "RESTORE",
): CreditAction | null {
  if (mode === "INITIAL" || mode === "REGENERATE_ALL")
    return "SINGLE_IMAGE_POST";
  if (mode === "REGENERATE_COPY") return "CAPTION_GENERATION";
  if (mode === "REGENERATE_VISUAL") return "IMAGE_REGENERATION";
  return null;
}
