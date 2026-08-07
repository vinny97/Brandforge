/**
 * Firecrawl schema-based extraction for onboarding intelligence.
 * Used with /v2/scrape formats: { type: "json", schema, prompt }.
 * Unknown fields stay empty — never invent.
 */

/** JSON Schema object accepted by Firecrawl scrape `json` format. */
export const CORE_BUSINESS_EXTRACTION_SCHEMA = {
  type: "object",
  properties: {
    business_name: { type: "string" },
    business_description_evidence: {
      type: "array",
      items: { type: "string" },
    },
    products: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          description: { type: "string" },
        },
      },
    },
    services: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          description: { type: "string" },
        },
      },
    },
    features: { type: "array", items: { type: "string" } },
    target_customers: { type: "array", items: { type: "string" } },
    business_model: { type: "string" },
    locations: { type: "array", items: { type: "string" } },
    markets_served: { type: "array", items: { type: "string" } },
    prices: { type: "array", items: { type: "string" } },
    offers: { type: "array", items: { type: "string" } },
    key_differentiators: { type: "array", items: { type: "string" } },
    claims: { type: "array", items: { type: "string" } },
    faq_topics: { type: "array", items: { type: "string" } },
    testimonials: {
      type: "array",
      items: {
        type: "object",
        properties: {
          quote: { type: "string" },
          source: { type: "string" },
        },
      },
    },
    case_studies: { type: "array", items: { type: "string" } },
    social_profiles: {
      type: "object",
      properties: {
        instagram: { type: "string" },
        facebook: { type: "string" },
        tiktok: { type: "string" },
        linkedin: { type: "string" },
        x: { type: "string" },
        youtube: { type: "string" },
      },
    },
    brand_terms: { type: "array", items: { type: "string" } },
    content_topics: { type: "array", items: { type: "string" } },
  },
} as const;

export const CORE_BUSINESS_EXTRACTION_PROMPT = [
  "Extract only facts explicitly present on this page.",
  "Do not invent products, services, prices, locations, or audiences.",
  "If a field is not clearly stated, use empty string or empty array.",
  "Products and services must be concrete things a customer can buy or book — not nav labels, slogans, or section titles.",
  "business_description_evidence: short verbatim-style phrases from the page that describe what the business does.",
  "key_differentiators and claims only when the page states them clearly.",
].join(" ");

export type FirecrawlBusinessExtraction = {
  business_name?: string | null;
  business_description_evidence?: string[];
  products?: Array<{ name?: string; description?: string } | string>;
  services?: Array<{ name?: string; description?: string } | string>;
  features?: string[];
  target_customers?: string[];
  business_model?: string | null;
  locations?: string[];
  markets_served?: string[];
  prices?: string[];
  offers?: string[];
  key_differentiators?: string[];
  claims?: string[];
  faq_topics?: string[];
  testimonials?: Array<{ quote?: string; source?: string } | string>;
  case_studies?: string[];
  social_profiles?: Record<string, string | undefined | null>;
  brand_terms?: string[];
  content_topics?: string[];
};

function asString(value: unknown, max = 240): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value.replace(/\s+/g, " ").trim().slice(0, max);
  return cleaned.length ? cleaned : null;
}

function asStringList(value: unknown, maxItems = 20, maxLen = 160): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    const text =
      typeof item === "string"
        ? asString(item, maxLen)
        : item && typeof item === "object"
          ? asString(
              (item as { name?: unknown; value?: unknown; quote?: unknown })
                .name ??
                (item as { value?: unknown }).value ??
                (item as { quote?: unknown }).quote,
              maxLen,
            )
          : null;
    if (!text) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(text);
    if (out.length >= maxItems) break;
  }
  return out;
}

function namedItems(
  value: unknown,
  maxItems = 16,
): Array<{ name: string; description: string | null }> {
  if (!Array.isArray(value)) return [];
  const out: Array<{ name: string; description: string | null }> = [];
  const seen = new Set<string>();
  for (const item of value) {
    if (typeof item === "string") {
      const name = asString(item, 80);
      if (!name) continue;
      const key = name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ name, description: null });
    } else if (item && typeof item === "object") {
      const record = item as { name?: unknown; description?: unknown };
      const name = asString(record.name, 80);
      if (!name) continue;
      const key = name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        name,
        description: asString(record.description, 240),
      });
    }
    if (out.length >= maxItems) break;
  }
  return out;
}

/**
 * Normalise Firecrawl `data.json` into a safe, provider-neutral shape.
 * Returns null when the payload is empty or unusable.
 */
export function normaliseFirecrawlBusinessExtraction(
  value: unknown,
): FirecrawlBusinessExtraction | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  const products = namedItems(raw.products);
  const services = namedItems(raw.services);
  const descriptionEvidence = asStringList(
    raw.business_description_evidence,
    8,
    280,
  );
  const features = asStringList(raw.features, 20);
  const offers = asStringList(raw.offers, 12);
  const differentiators = asStringList(raw.key_differentiators, 12);
  const claims = asStringList(raw.claims, 12);
  const locations = asStringList(raw.locations, 8, 120);
  const audiences = asStringList(raw.target_customers, 8, 120);
  const hasSignal =
    products.length +
      services.length +
      descriptionEvidence.length +
      features.length +
      offers.length +
      differentiators.length +
      claims.length +
      locations.length +
      audiences.length >
    0;
  if (!hasSignal) return null;

  const socialRaw =
    raw.social_profiles && typeof raw.social_profiles === "object"
      ? (raw.social_profiles as Record<string, unknown>)
      : {};
  const social_profiles: Record<string, string> = {};
  for (const [key, entry] of Object.entries(socialRaw)) {
    const url = asString(entry, 300);
    if (url && /^https?:\/\//i.test(url)) social_profiles[key] = url;
  }

  const testimonials: Array<{ quote: string; source?: string }> = [];
  if (Array.isArray(raw.testimonials)) {
    for (const item of raw.testimonials) {
      if (typeof item === "string") {
        const quote = asString(item, 400);
        if (quote) testimonials.push({ quote });
      } else if (item && typeof item === "object") {
        const quote = asString((item as { quote?: unknown }).quote, 400);
        const source = asString((item as { source?: unknown }).source, 120);
        if (quote) testimonials.push({ quote, source: source ?? undefined });
      }
      if (testimonials.length >= 10) break;
    }
  }

  return {
    business_name: asString(raw.business_name, 120),
    business_description_evidence: descriptionEvidence,
    products: products.map((item) => ({
      name: item.name,
      description: item.description ?? undefined,
    })),
    services: services.map((item) => ({
      name: item.name,
      description: item.description ?? undefined,
    })),
    features,
    target_customers: audiences,
    business_model: asString(raw.business_model, 80),
    locations,
    markets_served: asStringList(raw.markets_served, 8, 120),
    prices: asStringList(raw.prices, 12, 80),
    offers,
    key_differentiators: differentiators,
    claims,
    faq_topics: asStringList(raw.faq_topics, 12),
    testimonials,
    case_studies: asStringList(raw.case_studies, 8, 200),
    social_profiles,
    brand_terms: asStringList(raw.brand_terms, 16, 80),
    content_topics: asStringList(raw.content_topics, 16, 120),
  };
}

/** Firecrawl scrape format entry for schema-based JSON extraction. */
export function firecrawlBusinessJsonFormat() {
  return {
    type: "json" as const,
    schema: CORE_BUSINESS_EXTRACTION_SCHEMA,
    prompt: CORE_BUSINESS_EXTRACTION_PROMPT,
  };
}
