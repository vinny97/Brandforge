import type {
  BusinessCharacteristic,
  BusinessClassification,
  BusinessModel,
  ClassificationEvidence,
  ClassificationInput,
} from "./types";

type ClassificationSourcePage = {
  url: string;
  title?: string | null;
  content?: string | null;
};

type ClassificationBrand = {
  name: string;
  websiteUrl?: string | null;
  industry?: string | null;
  shortDescription?: string | null;
  detailedDescription?: string | null;
};

type Rule = {
  model: BusinessModel;
  terms: RegExp;
  industry?: string;
  characteristics: BusinessCharacteristic[];
};

const rules: Rule[] = [
  {
    model: "saas",
    terms:
      /\b(?:saas|software|platform|dashboard|workflow|integrat(?:e|ion)|api|sign in|log in|feature|subscription|app for)\b/i,
    industry: "software",
    characteristics: [
      "online",
      "subscription",
      "expertise_led",
      "high_consideration",
      "business_to_business",
    ],
  },
  {
    model: "ecommerce",
    terms:
      /\b(?:add to (?:cart|bag)|checkout|shop now|collections?|free delivery|shipping|product catalogue|size guide|online shop|e-?commerce)\b/i,
    characteristics: [
      "online",
      "one_time_purchase",
      "visual_product",
      "business_to_consumer",
    ],
  },
  {
    model: "local_service",
    terms:
      /\b(?:service area|call[- ]out|request a quote|book an inspection|emergency|we serve|repairs?|installation|maintenance|plumb(?:er|ing)?|electric(?:ian|al)?|boiler|trades?|contractor)\b/i,
    characteristics: [
      "local",
      "location_sensitive",
      "trust_sensitive",
      "appointment_based",
    ],
  },
  {
    model: "professional_service",
    terms:
      /\b(?:consultation|adviser|advisor|accounting|accountant|solicitor|legal|tax|compliance|financial planning)\b/i,
    characteristics: [
      "expertise_led",
      "high_consideration",
      "trust_sensitive",
      "regulated",
      "business_to_business",
    ],
  },
  {
    model: "hospitality",
    terms:
      /\b(?:menu|book a table|restaurant|cafe|bar|opening hours|food|drink)\b/i,
    characteristics: [
      "local",
      "physical_location",
      "repeat_purchase",
      "location_sensitive",
      "business_to_consumer",
    ],
  },
  {
    model: "health_wellness",
    terms:
      /\b(?:salon|treatment|beauty|wellness|fitness|gym|appointment|stylist)\b/i,
    characteristics: [
      "local",
      "appointment_based",
      "repeat_purchase",
      "trust_sensitive",
      "business_to_consumer",
    ],
  },
  {
    model: "agency",
    terms:
      /\b(?:agency|creative services|marketing services|our clients|case studies)\b/i,
    characteristics: [
      "expertise_led",
      "high_consideration",
      "business_to_business",
    ],
  },
  {
    model: "creator",
    terms: /\b(?:creator|newsletter|course|youtube|podcast|community)\b/i,
    characteristics: ["online", "founder_led", "expertise_led"],
  },
];

const industryRules: Array<{ industry: string; terms: RegExp }> = [
  {
    industry: "software",
    terms: /\b(?:software|saas|platform|api|dashboard)\b/i,
  },
  {
    industry: "ecommerce",
    terms: /\b(?:shop|store|products?|checkout|shipping)\b/i,
  },
  { industry: "plumbing", terms: /\b(?:plumb(?:er|ing)|boiler|drain)\b/i },
  { industry: "electrical", terms: /\b(?:electric(?:ian|al)|rewire)\b/i },
  { industry: "restaurant", terms: /\b(?:restaurant|menu|chef)\b/i },
  { industry: "cafe", terms: /\b(?:cafe|coffee|brunch)\b/i },
  { industry: "salon", terms: /\b(?:salon|hair|stylist|colouring)\b/i },
  { industry: "beauty", terms: /\b(?:beauty|treatment|aesthetics)\b/i },
  { industry: "fitness", terms: /\b(?:gym|fitness|personal training)\b/i },
  { industry: "accounting", terms: /\b(?:accounting|accountant|tax)\b/i },
  { industry: "legal", terms: /\b(?:solicitor|legal|law firm)\b/i },
  {
    industry: "marketing",
    terms: /\b(?:marketing|creator campaigns|advertising)\b/i,
  },
];

function sourceText(
  brand: ClassificationBrand,
  pages: ClassificationSourcePage[],
) {
  return [
    brand.name,
    brand.industry,
    brand.shortDescription,
    brand.detailedDescription,
    ...pages.flatMap((page) => [page.url, page.title, page.content]),
  ]
    .filter((value): value is string => Boolean(value))
    .join(" ");
}

function evidenceForPages(
  pages: ClassificationSourcePage[],
): ClassificationEvidence[] {
  return pages
    .filter((page) => Boolean(page.url))
    .slice(0, 6)
    .map((page) => ({
      url: page.url,
      label: page.title?.slice(0, 300) || page.url,
    }));
}

function normaliseIndustry(value: string | null | undefined) {
  return value?.trim().toLowerCase().replace(/\s+/g, "_") || null;
}

/**
 * Deterministic, explainable initial classification. It deliberately produces
 * a proposal; it does not overwrite a customer-confirmed record.
 */
export function deriveBusinessClassification(input: {
  workspaceId: string;
  brandId: string;
  brand: ClassificationBrand;
  pages: ClassificationSourcePage[];
}): ClassificationInput {
  const text = sourceText(input.brand, input.pages);
  const matches = rules
    .map((rule) => ({
      rule,
      matches:
        text.match(new RegExp(rule.terms.source, rule.terms.flags + "g"))
          ?.length ?? 0,
    }))
    .sort((left, right) => right.matches - left.matches);
  const winner = matches[0];
  const fallback: Rule = {
    model: "other",
    characteristics: ["online"],
    terms: /./,
  };
  const rule = winner?.matches ? winner.rule : fallback;
  const declaredIndustry = normaliseIndustry(input.brand.industry);
  const inferredIndustry =
    industryRules.find((item) => item.terms.test(text))?.industry ?? null;
  const industry =
    declaredIndustry ?? inferredIndustry ?? rule.industry ?? null;
  const modelConfidence = winner?.matches
    ? Math.min(0.95, 0.55 + winner.matches * 0.1)
    : 0.35;
  const industryConfidence = declaredIndustry
    ? 0.9
    : inferredIndustry
      ? 0.7
      : rule.industry
        ? 0.55
        : null;
  const characteristics = new Set<BusinessCharacteristic>(rule.characteristics);
  if (/\b(?:pricing|monthly|annual|per month|subscription)\b/i.test(text))
    characteristics.add("subscription");
  if (/\b(?:book|booking|appointment)\b/i.test(text))
    characteristics.add("appointment_based");
  if (/\b(?:emergency|same day|24\/7)\b/i.test(text))
    characteristics.add("emergency_service");
  if (/\b(?:before and after|transformation)\b/i.test(text))
    characteristics.add("visual_transformation");
  if (/\b(?:sale|offer|discount|promotion)\b/i.test(text))
    characteristics.add("promotion_sensitive");
  if (/\b(?:stock|restock|in stock|sold out)\b/i.test(text))
    characteristics.add("inventory_driven");
  const displayModel = rule.model.replaceAll("_", " ");
  const evidence = evidenceForPages(input.pages);
  const rationale = winner?.matches
    ? `Website signals indicate a ${displayModel} business${industry ? ` in ${industry.replaceAll("_", " ")}` : ""}. This is a proposed classification based on its public pages.`
    : "BrandForge could not confidently identify a business model from the available website pages. This proposed default needs review.";

  return {
    businessModel: rule.model,
    businessModelConfidence: modelConfidence,
    industry,
    industryConfidence,
    characteristics: [...characteristics].sort(),
    classificationSource: "WEBSITE_SCAN",
    reasoningSummary: rationale,
    sourceEvidence: evidence,
  };
}

export function mapClassificationRow(
  row: Record<string, unknown>,
): BusinessClassification {
  return {
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    brandId: String(row.brand_id),
    businessModel: row.business_model as BusinessModel,
    businessModelConfidence: Number(row.business_model_confidence),
    industry: typeof row.industry === "string" ? row.industry : null,
    industryConfidence:
      row.industry_confidence === null ? null : Number(row.industry_confidence),
    characteristics: Array.isArray(row.characteristics)
      ? (row.characteristics as BusinessCharacteristic[])
      : [],
    classificationSource:
      row.classification_source as BusinessClassification["classificationSource"],
    reasoningSummary: String(row.classification_reasoning_summary),
    sourceEvidence: Array.isArray(row.source_evidence)
      ? (row.source_evidence as ClassificationEvidence[])
      : [],
    customerConfirmed: Boolean(row.customer_confirmed),
    confirmedAt: typeof row.confirmed_at === "string" ? row.confirmed_at : null,
    confirmedByUserId:
      typeof row.confirmed_by_user_id === "string"
        ? row.confirmed_by_user_id
        : null,
    createdAt: typeof row.created_at === "string" ? row.created_at : undefined,
    updatedAt: typeof row.updated_at === "string" ? row.updated_at : undefined,
  };
}
