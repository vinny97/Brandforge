import type { PreviewContentItem } from "@/lib/onboarding/preview-content";

export type PremiumPreviewRole =
  | "PRODUCT_SHOWCASE"
  | "EDUCATIONAL_CAROUSEL"
  | "PROMO_OR_PROOF";

const ROLE_MATCHERS: Record<
  PremiumPreviewRole,
  (item: PreviewContentItem) => boolean
> = {
  PRODUCT_SHOWCASE: (item) =>
    /spotlight|product|service|benefit|how-it-works/i.test(item.itemKey) ||
    /spotlight|product|service|benefit/i.test(item.contentPillar),
  EDUCATIONAL_CAROUSEL: (item) =>
    item.format === "CAROUSEL" ||
    /education|tip|how-it-works|faq|objection|comparison/i.test(item.itemKey),
  PROMO_OR_PROOF: (item) =>
    /promotion|proof|story|engagement|opportunity/i.test(item.itemKey) ||
    /promot|proof|story|conversion/i.test(item.contentPillar),
};

/**
 * Score 8–12 candidates and pick three distinct roles for conversion previews.
 * Never returns the first three database rows blindly.
 */
export function selectPremiumPreviewTrio(
  items: PreviewContentItem[],
): {
  selected: Array<PreviewContentItem & { premiumRole: PremiumPreviewRole }>;
  remaining: PreviewContentItem[];
  selectionReasons: string[];
} {
  const ranked = [...items].sort((a, b) => b.previewScore - a.previewScore);
  const usedKeys = new Set<string>();
  const usedTemplates = new Set<string>();
  const selected: Array<PreviewContentItem & { premiumRole: PremiumPreviewRole }> =
    [];
  const reasons: string[] = [];
  const roles: PremiumPreviewRole[] = [
    "PRODUCT_SHOWCASE",
    "EDUCATIONAL_CAROUSEL",
    "PROMO_OR_PROOF",
  ];

  for (const role of roles) {
    const match = ranked.find((item) => {
      if (usedKeys.has(item.itemKey)) return false;
      if (usedTemplates.has(item.templateKey)) return false;
      return ROLE_MATCHERS[role](item);
    });
    const fallback = ranked.find(
      (item) =>
        !usedKeys.has(item.itemKey) && !usedTemplates.has(item.templateKey),
    );
    const pick = match ?? fallback;
    if (!pick) continue;
    usedKeys.add(pick.itemKey);
    usedTemplates.add(pick.templateKey);
    selected.push({
      ...pick,
      premiumRole: role,
      format:
        role === "EDUCATIONAL_CAROUSEL" ? "CAROUSEL" : pick.format,
      accessState: "FREE_PREVIEW",
    });
    reasons.push(
      match
        ? `Selected ${pick.itemKey} for ${role}`
        : `Fallback ${pick.itemKey} for ${role}`,
    );
  }

  // Ensure educational is carousel.
  for (const item of selected) {
    if (item.premiumRole === "EDUCATIONAL_CAROUSEL")
      item.format = "CAROUSEL";
    if (item.premiumRole === "PRODUCT_SHOWCASE") item.format = "IMAGE_POST";
  }

  const remaining = ranked
    .filter((item) => !usedKeys.has(item.itemKey))
    .map((item) => ({ ...item, accessState: "LOCKED" as const }));

  return { selected, remaining, selectionReasons: reasons };
}

/**
 * Pad planned ideas toward ~20 using remaining ranked items + day offsets.
 */
export function expandToPlannedConceptCount(
  items: PreviewContentItem[],
  target = 20,
): PreviewContentItem[] {
  if (items.length >= target) return items.slice(0, target);
  const expanded = [...items];
  let day = items.length + 1;
  let cycle = 1;
  while (expanded.length < target) {
    const source = items[(expanded.length - items.length) % items.length]!;
    expanded.push({
      ...source,
      itemKey: `${source.itemKey}-plan-${cycle}-${expanded.length}`,
      topic: `${source.topic} (plan ${cycle})`,
      recommendedDay: Math.min(14, day),
      accessState: "LOCKED",
      previewScore: Math.max(1, source.previewScore - cycle * 0.15),
    });
    day += 1;
    if (expanded.length % items.length === 0) cycle += 1;
  }
  return expanded;
}

export function nextReplacementCandidate(
  remaining: PreviewContentItem[],
  excludedKeys: Set<string>,
  failedRole?: PremiumPreviewRole,
): PreviewContentItem | null {
  const ranked = [...remaining].sort((a, b) => b.previewScore - a.previewScore);
  if (failedRole) {
    const roleMatch = ranked.find(
      (item) =>
        !excludedKeys.has(item.itemKey) && ROLE_MATCHERS[failedRole](item),
    );
    if (roleMatch) return roleMatch;
  }
  return ranked.find((item) => !excludedKeys.has(item.itemKey)) ?? null;
}
