import type { UnifiedTemplate } from "./unified-registry";

export const RENDRKIT_QUALIFICATION_STATUSES = [
  "QUALIFIED_FOR_QA",
  "REJECTED_SLOT_MODEL",
  "REJECTED_VISUAL_QUALITY",
  "REJECTED_AD_STYLE",
  "REJECTED_LAYOUT_LIMITATION",
] as const;
export type RendrKitQualificationStatus =
  (typeof RENDRKIT_QUALIFICATION_STATUSES)[number];

export type RendrKitQualification = {
  status: RendrKitQualificationStatus;
  semanticSlotMap: Record<string, string>;
  reasons: string[];
  canUseCustomerAsset: boolean;
  logicalAspectRatio: "4:5";
};

const semanticSlotNames: Record<string, string> = {
  heading: "headline",
  headline: "headline",
  title: "headline",
  subheading: "supporting_text",
  body: "supporting_text",
  description: "supporting_text",
  cta_text: "cta",
  cta: "cta",
  logo_url: "logo",
  image_url: "hero_image",
  imageurl: "hero_image",
};

/**
 * Deterministic gate before any paid fixture rendering. A RendrKit layout must
 * accept our real image URL and expose intelligible text slots; a stock-only
 * `photoQuery` layout is not evidence-first and is rejected here.
 */
export function qualifyRendrKitTemplate(
  template: UnifiedTemplate,
): RendrKitQualification {
  const rawSlots = [
    ...template.requiredSlots,
    ...template.optionalSlots,
  ].map((slot) => slot.toLowerCase());
  const semanticSlotMap = Object.fromEntries(
    rawSlots
      .map((slot) => [slot, semanticSlotNames[slot]])
      .filter((entry): entry is [string, string] => Boolean(entry[1])),
  );
  const style = `${template.id} ${(template.styleTags ?? []).join(" ")}`.toLowerCase();
  const needsPhoto = template.assetSemantics?.needsPhoto === true;
  const canUseCustomerAsset = needsPhoto;
  const hasHeadline = Object.values(semanticSlotMap).includes("headline");
  const adStyle = /sale|coupon|discount|pricing|countdown|banner|announcement|promo/.test(style);
  const documentLayout = /certificate|agreement|invoice|contract|proposal|kanban|swot|org-chart|flowchart|mind-map|matrix/.test(style);

  if (adStyle)
    return { status: "REJECTED_AD_STYLE", semanticSlotMap, canUseCustomerAsset, logicalAspectRatio: "4:5", reasons: ["Commercial call-to-action layout is not suitable for default organic social."] };
  if (documentLayout)
    return { status: "REJECTED_LAYOUT_LIMITATION", semanticSlotMap, canUseCustomerAsset, logicalAspectRatio: "4:5", reasons: ["Document or diagram layout is not a reusable social creative."] };
  if (!hasHeadline)
    return { status: "REJECTED_SLOT_MODEL", semanticSlotMap, canUseCustomerAsset, logicalAspectRatio: "4:5", reasons: ["No required headline slot maps cleanly to BrandForge copy."] };
  if (!canUseCustomerAsset)
    return { status: "REJECTED_SLOT_MODEL", semanticSlotMap, canUseCustomerAsset, logicalAspectRatio: "4:5", reasons: ["Template does not declare real-image support; photoQuery/stock-only rendering is not eligible."] };
  return { status: "QUALIFIED_FOR_QA", semanticSlotMap, canUseCustomerAsset, logicalAspectRatio: "4:5", reasons: ["Supports a real image URL and a semantic headline slot; requires four-business visual QA."] };
}

export function isLogicalFourByFive(width: number, height: number) {
  return width > 0 && height > 0 && Math.abs(width / height - 4 / 5) < 0.005;
}
