/**
 * Free onboarding preview policy.
 * Customers see a small number of fully rendered posts; the rest stay locked
 * until they choose a plan (subscribe / pricing during onboarding).
 */
export const FREE_PREVIEW_RENDER_COUNT = 2;

/** Planned ideas unlocked after pay (shown as “+N more” on the locked teaser). */
export const LOCKED_PLAN_PLUS_COUNT = 20;

/** Ready when this many free posts pass the quality gate. */
export const FREE_PREVIEW_READY_THRESHOLD = FREE_PREVIEW_RENDER_COUNT;

export function freePreviewReady(readyCount: number) {
  return readyCount >= FREE_PREVIEW_READY_THRESHOLD;
}
