import { selectOverlayComposition } from "./composition-selector";
import { resolveSafeTextPlacement } from "./safe-placement";
import type {
  CreativeImageAnalysis,
  CreativeProtectedRegion,
  CreativePurpose,
  HtmlSocialRenderInput,
  HtmlSocialTemplateId,
} from "./types";

const OVERLAY_TEMPLATE_IDS = new Set<HtmlSocialTemplateId>([
  "full-bleed-bottom-left-01",
  "full-bleed-top-left-01",
  "full-bleed-centered-01",
  "floating-glass-panel-01",
]);

const PURPOSE_FAMILIES: Record<
  CreativePurpose,
  readonly HtmlSocialTemplateId[]
> = {
  photo: [
    "minimal-branded-photo-01",
    "photo-first-context-01",
    "editorial-brand-02",
  ],
  product: [
    "food-spotlight-01",
    "minimal-branded-photo-01",
    "editorial-brand-02",
    "photo-first-context-01",
  ],
  educational: [
    "simple-educational-01",
    "photo-first-context-01",
    "editorial-brand-02",
  ],
  engagement: [
    "conversation-moment-01",
    "minimal-branded-photo-01",
    "photo-first-context-01",
  ],
  "brand-story": [
    "editorial-brand-02",
    "photo-first-context-01",
    "minimal-branded-photo-01",
  ],
};

function leastRecentlyUsed(
  candidates: readonly HtmlSocialTemplateId[],
  history: HtmlSocialTemplateId[],
) {
  const recent = history.slice(-4);
  return (
    candidates.find((candidate) => !recent.includes(candidate)) ??
    [...candidates].sort(
      (left, right) =>
        history.filter((item) => item === left).length -
        history.filter((item) => item === right).length,
    )[0]
  );
}

export type OrganicFeedPresentationSlot = {
  purpose: CreativePurpose;
  headline?: string;
  body?: string;
  hasHeroImage: boolean;
  analysis?: CreativeImageAnalysis;
  protectedRegions?: CreativeProtectedRegion[];
};

export type OrganicFeedPresentationDecision = {
  templateId: HtmlSocialTemplateId;
  composition?: HtmlSocialRenderInput["composition"];
  reason: string;
  fallbackUsed: boolean;
};

/**
 * Plan the feed as a sequence. The selected layout considers recent choices,
 * content purpose, image evidence and collision safety rather than styling
 * every post independently.
 */
export function planOrganicFeedPresentations(input: {
  slots: OrganicFeedPresentationSlot[];
  recentTemplateIds?: HtmlSocialTemplateId[];
}): OrganicFeedPresentationDecision[] {
  const history = [...(input.recentTemplateIds ?? [])];
  return input.slots.map((slot) => {
    if (!slot.hasHeroImage) {
      const templateId: HtmlSocialTemplateId =
        slot.purpose === "engagement"
          ? "conversation-moment-01"
          : "simple-educational-01";
      history.push(templateId);
      return {
        templateId,
        reason:
          "No approved image exists; use a deterministic text-led layout.",
        fallbackUsed: true,
      };
    }
    if (!slot.headline && !slot.body) {
      history.push("photo-only-01");
      return {
        templateId: "photo-only-01",
        reason:
          "The approved real image is strong enough to be the complete post.",
        fallbackUsed: false,
      };
    }

    const placement = slot.analysis
      ? resolveSafeTextPlacement({
          analysis: slot.analysis,
          protectedRegions: slot.protectedRegions,
          allowCenter: slot.purpose === "engagement",
        })
      : null;
    const overlayTemplateId = selectOverlayComposition({
      purpose: slot.purpose,
      headline: slot.headline,
      body: slot.body,
      analysis: slot.analysis,
      recentlyUsed: history.slice(-3),
    });
    const baseCandidates = PURPOSE_FAMILIES[slot.purpose];
    const overlayFirst =
      slot.purpose === "product" ||
      slot.purpose === "engagement" ||
      slot.purpose === "brand-story";
    const overlayRecentlyUsed = history
      .slice(-3)
      .some((templateId) => OVERLAY_TEMPLATE_IDS.has(templateId));
    const candidates = placement?.safe
      ? overlayFirst && !overlayRecentlyUsed
        ? [overlayTemplateId, ...baseCandidates]
        : [...baseCandidates, overlayTemplateId]
      : [...baseCandidates];
    const templateId = leastRecentlyUsed(candidates, history);
    history.push(templateId);
    const usesOverlay = OVERLAY_TEMPLATE_IDS.has(templateId);
    return {
      templateId,
      composition:
        usesOverlay && placement
          ? {
              textPosition: placement.position ?? undefined,
              textColor: placement.textColor,
              contrastTreatment: placement.contrastTreatment,
            }
          : undefined,
      reason: placement
        ? usesOverlay
          ? "Placed copy in the highest-scoring non-colliding image region."
          : placement.safe
            ? "Selected a purpose-matched photo layout while rotating recent presentation families."
            : "The image has no safe overlay zone, so copy is kept in a separate layout region."
        : "Used purpose and feed history because image analysis was unavailable.",
      fallbackUsed: Boolean(placement && !placement.safe),
    };
  });
}
