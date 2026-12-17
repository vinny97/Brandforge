/**
 * Free onboarding preview policy.
 * Customers see a small number of fully rendered posts; the rest stay locked
 * until they choose a plan (subscribe / pricing during onboarding).
 *
 * Conversion goal for the free pair:
 * 1. “You understand my business” (asset-led / recognisable)
 * 2. “You can create content I would actually use” (value / education / conversion)
 */
export const FREE_PREVIEW_RENDER_COUNT = 3;

/** Planned ideas unlocked after pay (shown as “+N more”). */
export const LOCKED_PLAN_PLUS_COUNT = 20;

/** How many locked follow-up posts to show as teasers (plan value, not editable). */
export const LOCKED_PLAN_VISIBLE_COUNT = 8;

/** Ready when this many free posts pass the quality gate. */
export const FREE_PREVIEW_READY_THRESHOLD = FREE_PREVIEW_RENDER_COUNT;

export function freePreviewReady(readyCount: number) {
  return readyCount >= FREE_PREVIEW_READY_THRESHOLD;
}

/** Customer-facing purpose label for a free preview role. */
export function freePreviewPurposeLabel(
  role?: string | null,
  contentPillar?: string | null,
): string {
  const key = `${role ?? ""} ${contentPillar ?? ""}`.toLowerCase();
  if (
    /product_showcase|spotlight|product|service|screenshot|asset|venue|menu/.test(
      key,
    )
  )
    return "Your business, made clear";
  if (/education|tip|carousel|checklist|process|how/.test(key))
    return "Useful content for your audience";
  if (/promo|proof|trust|offer|comparison|benefit|conversion/.test(key))
    return "Why customers choose you";
  return "Created for your brand";
}
