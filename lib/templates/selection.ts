import type { OutputFormat } from "@/lib/domain/types";
import type { SocialProvider } from "@/lib/social/capability-types";

import {
  supportsFormat,
  type CreativeTemplateDefinition,
  type TemplateCategory,
  type TemplateTone,
} from "./contract";

export const TEMPLATE_SELECTION_REASON_CODES = [
  "NO_QUALIFIED_TEMPLATES",
  "NO_TEMPLATE_FOR_FORMAT",
  "NO_TEMPLATE_FOR_PLATFORM",
  "NO_TEMPLATE_FOR_TONE",
  "NO_TEMPLATE_FOR_ASSET_COUNT",
  "CATEGORY_FALLBACK",
  "RECENT_TEMPLATE_AVOIDED",
] as const;
export type TemplateSelectionReasonCode =
  (typeof TEMPLATE_SELECTION_REASON_CODES)[number];

export type TemplateSelectionRequest = {
  category: TemplateCategory;
  assetCount: number;
  tone: TemplateTone;
  format: OutputFormat;
  platform: SocialProvider;
  recentTemplateIds?: string[];
};

export type TemplateSelectionResult = {
  template: CreativeTemplateDefinition | null;
  reasonCodes: TemplateSelectionReasonCode[];
  consideredTemplateIds: string[];
};

const categoryFamilies: Partial<Record<TemplateCategory, TemplateCategory[]>> = {
  PRODUCT_SHOWCASE: ["FEATURE_SPOTLIGHT", "NEW_PRODUCT", "MENU_ITEM"],
  SERVICE_SHOWCASE: ["NEW_SERVICE", "FEATURE_SPOTLIGHT"],
  OFFER: ["CALL_TO_ACTION", "ANNOUNCEMENT"],
  ANNOUNCEMENT: ["NEW_PRODUCT", "NEW_SERVICE", "CALL_TO_ACTION"],
  TESTIMONIAL: ["CUSTOMER_RESULT", "QUOTE"],
  CUSTOMER_RESULT: ["TESTIMONIAL", "QUOTE"],
  EDUCATIONAL_TIP: ["LIST", "FEATURE_SPOTLIGHT"],
  LIST: ["EDUCATIONAL_TIP", "FEATURE_SPOTLIGHT"],
  QUOTE: ["FOUNDER_INSIGHT", "TESTIMONIAL"],
  FOUNDER_INSIGHT: ["QUOTE", "EDUCATIONAL_TIP"],
};

function categoryScore(
  template: CreativeTemplateDefinition,
  requested: TemplateCategory,
) {
  if (template.category === requested) return 0;
  const family = categoryFamilies[requested] ?? [];
  const index = family.indexOf(template.category);
  return index < 0 ? 2 : index + 1;
}

function supportsAssetCount(
  template: CreativeTemplateDefinition,
  assetCount: number,
) {
  if (assetCount === 0) return template.requirements.supportsNoImage;
  return (
    assetCount >= template.requirements.minImages &&
    assetCount <= template.requirements.maxImages
  );
}

/**
 * Selects only pre-qualified definitions. Tie-breaking is intentionally lexical
 * so the same input produces the same template on every worker and retry.
 */
export function selectTemplate(
  templates: readonly CreativeTemplateDefinition[],
  request: TemplateSelectionRequest,
): TemplateSelectionResult {
  const reasonCodes: TemplateSelectionReasonCode[] = [];
  const qualified = templates.filter((template) => template.status === "QUALIFIED");
  if (!qualified.length)
    return { template: null, reasonCodes: ["NO_QUALIFIED_TEMPLATES"], consideredTemplateIds: [] };

  const formatCompatible = qualified.filter((template) =>
    template.supportedFormats.includes(request.format),
  );
  if (!formatCompatible.length)
    return {
      template: null,
      reasonCodes: ["NO_TEMPLATE_FOR_FORMAT"],
      consideredTemplateIds: qualified.map((template) => template.id),
    };
  const platformCompatible = formatCompatible.filter((template) =>
    supportsFormat(template, request.format, request.platform),
  );
  if (!platformCompatible.length)
    return {
      template: null,
      reasonCodes: ["NO_TEMPLATE_FOR_PLATFORM"],
      consideredTemplateIds: formatCompatible.map((template) => template.id),
    };
  const toneCompatible = platformCompatible.filter((template) =>
    template.supportedTones.includes(request.tone),
  );
  if (!toneCompatible.length)
    return {
      template: null,
      reasonCodes: ["NO_TEMPLATE_FOR_TONE"],
      consideredTemplateIds: platformCompatible.map((template) => template.id),
    };
  const assetCompatible = toneCompatible.filter((template) =>
    supportsAssetCount(template, request.assetCount),
  );
  if (!assetCompatible.length)
    return {
      template: null,
      reasonCodes: ["NO_TEMPLATE_FOR_ASSET_COUNT"],
      consideredTemplateIds: toneCompatible.map((template) => template.id),
    };

  const recent = new Set(request.recentTemplateIds ?? []);
  const withoutRecent = assetCompatible.filter((template) => !recent.has(template.id));
  const candidates = withoutRecent.length ? withoutRecent : assetCompatible;
  if (withoutRecent.length !== assetCompatible.length)
    reasonCodes.push("RECENT_TEMPLATE_AVOIDED");
  const selected = [...candidates].sort(
    (left, right) =>
      categoryScore(left, request.category) - categoryScore(right, request.category) ||
      left.id.localeCompare(right.id),
  )[0]!;
  if (categoryScore(selected, request.category) > 0)
    reasonCodes.push("CATEGORY_FALLBACK");
  return {
    template: selected,
    reasonCodes,
    consideredTemplateIds: assetCompatible.map((template) => template.id).sort(),
  };
}
