/**
 * Firecrawl schema-based extraction for business-model-specific intelligence.
 * Used on high-value pages during DEEP_SCAN (cost-controlled).
 */

export const ECOMMERCE_PRODUCT_EXTRACTION_SCHEMA = {
  type: "object",
  properties: {
    products: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          url: { type: "string" },
          description: { type: "string" },
          price: { type: "string" },
          currency: { type: "string" },
          sale_price: { type: "string" },
          category: { type: "string" },
          variants: { type: "array", items: { type: "string" } },
          sku: { type: "string" },
          availability: { type: "string" },
          image_urls: { type: "array", items: { type: "string" } },
          features: { type: "array", items: { type: "string" } },
          benefits: { type: "array", items: { type: "string" } },
          ingredients_materials: { type: "array", items: { type: "string" } },
          use_cases: { type: "array", items: { type: "string" } },
          collection: { type: "string" },
        },
      },
    },
  },
} as const;

export const ECOMMERCE_PRODUCT_EXTRACTION_PROMPT = [
  "Extract product catalogue facts explicitly present on this page.",
  "Do not invent prices, SKUs, variants, or availability.",
  "Each product must have a concrete name a customer can buy.",
  "Leave unknown fields empty.",
].join(" ");

export const SAAS_EXTRACTION_SCHEMA = {
  type: "object",
  properties: {
    product_name: { type: "string" },
    job_to_be_done: { type: "string" },
    features: { type: "array", items: { type: "string" } },
    integrations: { type: "array", items: { type: "string" } },
    pricing_plans: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          price: { type: "string" },
          billing_period: { type: "string" },
        },
      },
    },
    use_cases: { type: "array", items: { type: "string" } },
    target_customer_types: { type: "array", items: { type: "string" } },
    industries: { type: "array", items: { type: "string" } },
    workflows: { type: "array", items: { type: "string" } },
    comparisons: { type: "array", items: { type: "string" } },
    security_compliance_claims: { type: "array", items: { type: "string" } },
    customer_stories: { type: "array", items: { type: "string" } },
  },
} as const;

export const SAAS_EXTRACTION_PROMPT = [
  "Extract SaaS product facts explicitly present on this page.",
  "Do not invent features, pricing, integrations, or security claims.",
  "pricing_plans only when plan names or prices are shown.",
  "Leave unknown fields empty.",
].join(" ");

export const LOCAL_SERVICE_EXTRACTION_SCHEMA = {
  type: "object",
  properties: {
    services: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          description: { type: "string" },
          price: { type: "string" },
        },
      },
    },
    service_areas: { type: "array", items: { type: "string" } },
    location: { type: "string" },
    opening_hours: { type: "array", items: { type: "string" } },
    booking_links: { type: "array", items: { type: "string" } },
    team: { type: "array", items: { type: "string" } },
    local_differentiators: { type: "array", items: { type: "string" } },
    faqs: {
      type: "array",
      items: {
        type: "object",
        properties: {
          question: { type: "string" },
          answer: { type: "string" },
        },
      },
    },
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
    has_before_after_evidence: { type: "boolean" },
  },
} as const;

export const LOCAL_SERVICE_EXTRACTION_PROMPT = [
  "Extract local service business facts explicitly present on this page.",
  "Do not invent services, prices, hours, or service areas.",
  "Services must be concrete things a customer can book or buy.",
  "Leave unknown fields empty.",
].join(" ");

export type SpecialisedSchemaKind = "ecommerce" | "saas" | "local_service";

export function firecrawlSpecialisedJsonFormat(kind: SpecialisedSchemaKind) {
  if (kind === "ecommerce") {
    return {
      type: "json" as const,
      schema: ECOMMERCE_PRODUCT_EXTRACTION_SCHEMA,
      prompt: ECOMMERCE_PRODUCT_EXTRACTION_PROMPT,
    };
  }
  if (kind === "saas") {
    return {
      type: "json" as const,
      schema: SAAS_EXTRACTION_SCHEMA,
      prompt: SAAS_EXTRACTION_PROMPT,
    };
  }
  return {
    type: "json" as const,
    schema: LOCAL_SERVICE_EXTRACTION_SCHEMA,
    prompt: LOCAL_SERVICE_EXTRACTION_PROMPT,
  };
}
