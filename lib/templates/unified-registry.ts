import type { CreativeTemplateDefinition } from "./contract";

export type UnifiedTemplateStatus =
  | "DRAFT"
  | "QA"
  | "APPROVED"
  | "ONBOARDING_APPROVED"
  | "DISABLED";
export type UnifiedTemplateProvider = "INTERNAL" | "RENDRKIT" | "IMEJIS";

export type UnifiedTemplate = {
  id: string;
  provider: UnifiedTemplateProvider;
  providerTemplateId?: string;
  templateFamily: string;
  creativeContext: "ORGANIC_SOCIAL" | "PROMOTIONAL_SOCIAL" | "PAID_AD";
  businessTypes: string[];
  contentPurposes: string[];
  marketingGoals: string[];
  supportedPlatforms: string[];
  requiredSlots: string[];
  optionalSlots: string[];
  assetSemantics?: Record<string, unknown>;
  textCapacity?: Record<string, unknown>;
  styleTags?: string[];
  qualityScore?: number;
  organicSuitabilityScore?: number;
  promotionalSuitabilityScore?: number;
  paidAdSuitabilityScore?: number;
  status: UnifiedTemplateStatus;
};

export function internalToUnified(
  definition: CreativeTemplateDefinition,
): UnifiedTemplate {
  return {
    id: definition.id,
    provider: "INTERNAL",
    templateFamily: definition.metadata.family,
    creativeContext: definition.metadata.creativeContext ?? "ORGANIC_SOCIAL",
    businessTypes: definition.metadata.businessTypes,
    contentPurposes: definition.metadata.purposes,
    marketingGoals: definition.metadata.goals,
    supportedPlatforms: definition.supportedPlatforms,
    requiredSlots: [
      ...definition.requirements.requiredFields,
      ...(definition.assetSlots ?? [])
        .filter((slot) => slot.required)
        .map((slot) => canonicalSlot(slot.name)),
    ],
    optionalSlots: (definition.assetSlots ?? [])
      .filter((slot) => !slot.required)
      .map((slot) => canonicalSlot(slot.name)),
    assetSemantics: Object.fromEntries(
      (definition.assetSlots ?? []).map((slot) => [slot.name, slot]),
    ),
    textCapacity: {
      headline: definition.textConstraints.headlineMaxCharacters,
      supportingText: definition.textConstraints.supportingTextMaxCharacters,
      cta: definition.textConstraints.ctaMaxCharacters,
    },
    styleTags: definition.metadata.visualStyleTags,
    organicSuitabilityScore: definition.metadata.organicSocialSuitabilityScore,
    promotionalSuitabilityScore:
      definition.metadata.promotionalSocialSuitabilityScore,
    qualityScore: 1,
    status: definition.status === "QUALIFIED" ? "QA" : definition.status,
  };
}

function canonicalSlot(slot: string) {
  return slot
    .replace(/([a-z])([A-Z])/g, "$1_$2")
    .replace(/^hero_image$/i, "hero_image")
    .replace(/^before_image$/i, "before_image")
    .replace(/^after_image$/i, "after_image")
    .toLowerCase();
}

/** New RendrKit discoveries must be classified before resolver exposure. */
export function normalizeRendrKitTemplate(
  raw: Record<string, unknown>,
): UnifiedTemplate {
  const id = String(raw.id ?? raw.templateId ?? raw.slug ?? "unknown");
  const name = String(raw.name ?? raw.title ?? raw.slug ?? id);
  const category = String(raw.category ?? raw.family ?? "UNKNOWN");
  const tags = [
    ...asStrings(raw.tags),
    ...asStrings(raw.styleTags),
    name,
    category,
  ];
  const classification = classifyRendrKitTemplate({ id, name, category, tags });
  const slots = toSlots(raw.slots ?? raw.dynamic_slots ?? raw.variables);
  return {
    id: `rendrkit:${id}`,
    provider: "RENDRKIT",
    providerTemplateId: id,
    templateFamily: classification.templateFamily,
    creativeContext: classification.creativeContext,
    businessTypes: classification.businessTypes,
    contentPurposes: classification.contentPurposes,
    marketingGoals: classification.marketingGoals,
    supportedPlatforms: asStrings(raw.supportedPlatforms ?? raw.platforms)
      .map((platform) => platform.toUpperCase())
      .filter(Boolean)
      .concat("INSTAGRAM")
      .filter((value, index, values) => values.indexOf(value) === index),
    requiredSlots: slots
      .filter(
        (slot) =>
          typeof slot === "object" &&
          slot &&
          (slot as Record<string, unknown>).required === true,
      )
      .map((slot) => String((slot as Record<string, unknown>).name ?? ""))
      .filter(Boolean),
    optionalSlots: slots
      .filter(
        (slot) =>
          typeof slot === "object" &&
          slot &&
          (slot as Record<string, unknown>).required !== true,
      )
      .map((slot) => String((slot as Record<string, unknown>).name ?? ""))
      .filter(Boolean),
    styleTags: tags,
    assetSemantics: {
      sourceName: name,
      sourceCategory: category,
      needsPhoto: raw.needsPhoto === true,
      rawSlotNames: slots.map((slot) => String(slot.name ?? "")).filter(Boolean),
    },
    qualityScore: classification.qualityScore,
    organicSuitabilityScore: classification.organicSuitabilityScore,
    promotionalSuitabilityScore: classification.promotionalSuitabilityScore,
    paidAdSuitabilityScore: classification.paidAdSuitabilityScore,
    status: "DRAFT",
  };
}

function asStrings(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String).filter(Boolean);
  if (typeof value === "string") return [value];
  return [];
}

function toSlots(value: unknown): Record<string, unknown>[] {
  if (Array.isArray(value)) {
    return value.filter(
      (slot): slot is Record<string, unknown> => Boolean(slot) && typeof slot === "object",
    );
  }
  if (value && typeof value === "object") {
    return Object.entries(value).map(([name, details]) =>
      details && typeof details === "object"
        ? { name, ...(details as Record<string, unknown>) }
        : { name },
    );
  }
  return [];
}

/** Conservative discovery classification only. DRAFT templates are never eligible to render. */
function classifyRendrKitTemplate(input: {
  id: string;
  name: string;
  category: string;
  tags: string[];
}) {
  const text = `${input.id} ${input.name} ${input.category} ${input.tags.join(" ")}`.toLowerCase();
  const includes = (...terms: string[]) => terms.some((term) => text.includes(term));
  const promotional = includes("sale", "offer", "discount", "promo", "advert", "ad-", "campaign", "launch");
  const beforeAfter = includes("before", "after", "comparison", "transform");
  const product = includes("product", "ecommerce", "shop", "catalog");
  const testimonial = includes("testimonial", "review", "quote");
  const educational = includes("tip", "education", "how-to", "guide", "carousel");
  const organic = !promotional || testimonial || educational || beforeAfter;

  return {
    templateFamily: beforeAfter
      ? "BEFORE_AFTER_PROOF"
      : product
        ? "PRODUCT_SHOWCASE"
        : testimonial
          ? "TESTIMONIAL"
          : educational
            ? "EDUCATIONAL"
            : promotional
              ? "PROMOTIONAL"
              : "SOCIAL_GENERIC",
    creativeContext: promotional && !organic ? "PROMOTIONAL_SOCIAL" : "ORGANIC_SOCIAL",
    businessTypes: product ? ["ECOMMERCE", "GENERIC"] : beforeAfter ? ["BEAUTY", "HEALTH", "LOCAL_SERVICE", "GENERIC"] : ["GENERIC"],
    contentPurposes: beforeAfter ? ["PROOF"] : testimonial ? ["SOCIAL_PROOF"] : educational ? ["EDUCATE"] : product ? ["SHOWCASE"] : promotional ? ["PROMOTE"] : ["AWARENESS"],
    marketingGoals: promotional ? ["CONVERSION"] : testimonial || beforeAfter ? ["TRUST"] : ["ENGAGEMENT"],
    qualityScore: beforeAfter || testimonial || product ? 0.7 : 0.55,
    organicSuitabilityScore: organic ? (beforeAfter || testimonial || educational ? 0.75 : 0.55) : 0.2,
    promotionalSuitabilityScore: promotional || product ? 0.8 : 0.35,
    paidAdSuitabilityScore: promotional ? 0.85 : product ? 0.7 : 0.35,
  } as const;
}
