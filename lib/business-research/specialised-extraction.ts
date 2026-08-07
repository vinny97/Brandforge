/**
 * Business-model specialised website intelligence.
 * Ecommerce products, SaaS product facts, local service details.
 *
 * Prefer evidence present on the page. Unknown stays empty/null.
 */

import type { BusinessTypeHint } from "./page-ranking";
import type { BusinessResearchPageResult } from "./contracts";
import {
  extractStructuredFromPage,
  type PageStructuredExtraction,
} from "./structured-extraction";

export type SpecialisedExtractionKind =
  | "ecommerce"
  | "saas"
  | "local_service"
  | "hospitality"
  | "general";

export type EcommerceProductEntity = {
  name: string;
  url: string | null;
  description: string | null;
  price: string | null;
  currency: string | null;
  salePrice: string | null;
  category: string | null;
  variants: string[];
  sku: string | null;
  availability: string | null;
  imageUrls: string[];
  features: string[];
  benefits: string[];
  ingredientsMaterials: string[];
  useCases: string[];
  collection: string | null;
  sourceUrl: string;
  confidence: number;
};

export type SaasIntelligence = {
  productName: string | null;
  jobToBeDone: string | null;
  features: Array<{ value: string; sourceUrl: string; confidence: number }>;
  integrations: string[];
  pricingPlans: Array<{
    name: string;
    price: string | null;
    billingPeriod: string | null;
    sourceUrl: string;
  }>;
  useCases: string[];
  targetCustomerTypes: string[];
  industries: string[];
  workflows: string[];
  comparisons: string[];
  securityClaims: string[];
  customerStories: string[];
  sourceUrls: string[];
};

export type LocalServiceIntelligence = {
  services: Array<{
    name: string;
    description: string | null;
    price: string | null;
    sourceUrl: string;
    confidence: number;
  }>;
  serviceAreas: string[];
  location: string | null;
  openingHours: string[];
  bookingLinks: string[];
  team: string[];
  localDifferentiators: string[];
  hasBeforeAfterEvidence: boolean;
  sourceUrls: string[];
};

export type SpecialisedIntelligence = {
  kind: SpecialisedExtractionKind;
  ecommerce: { products: EcommerceProductEntity[] } | null;
  saas: SaasIntelligence | null;
  local: LocalServiceIntelligence | null;
  /** Summary counts for result_summary / dashboards (no provider jargon). */
  summary: {
    productCount: number;
    serviceCount: number;
    featureCount: number;
    pricingPlanCount: number;
    locationSignals: number;
  };
};

function clean(value: string, max = 240) {
  return value.replace(/\s+/g, " ").trim().slice(0, max);
}

function uniqueStrings(values: string[], max = 30) {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values) {
    const text = clean(value, 160);
    if (!text || text.length < 2) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(text);
    if (out.length >= max) break;
  }
  return out;
}

/** Map Firecrawl business-type hint → specialised extraction path. */
export function specialisedKindFromBusinessType(
  hint?: BusinessTypeHint | string | null,
): SpecialisedExtractionKind {
  const value = (hint ?? "general").toLowerCase();
  if (value === "saas") return "saas";
  if (value === "ecommerce") return "ecommerce";
  if (value === "hospitality") return "hospitality";
  if (
    value === "local_service" ||
    value === "beauty" ||
    value === "agency" ||
    value === "professional_service" ||
    value === "health_wellness"
  )
    return "local_service";
  return "general";
}

/** Schema kind for optional Firecrawl specialised JSON (deep scan). */
export function specialisedSchemaKindFor(
  kind: SpecialisedExtractionKind,
): "ecommerce" | "saas" | "local_service" | null {
  if (kind === "ecommerce" || kind === "hospitality") return "ecommerce";
  if (kind === "saas") return "saas";
  if (kind === "local_service") return "local_service";
  return null;
}

/**
 * Prefer specialised pages for secondary Firecrawl JSON extraction.
 * Returns absolute URLs already selected in the scan, ordered by value.
 */
export function pickSpecialisedJsonPageUrls(input: {
  kind: SpecialisedExtractionKind;
  pageUrls: string[];
  limit?: number;
}): string[] {
  const limit = input.limit ?? 2;
  const scored = input.pageUrls.map((url) => {
    const path = url.toLowerCase();
    let score = 0;
    if (input.kind === "ecommerce" || input.kind === "hospitality") {
      if (/\/products?\/|\/collections?\/|\/shop|\/menu|\/catalog/.test(path))
        score += 100;
      if (/\/pricing|\/offers?/.test(path)) score += 40;
    } else if (input.kind === "saas") {
      if (/\/features?|\/product|\/platform|\/solutions?/.test(path)) score += 100;
      if (/\/pricing|\/plans?/.test(path)) score += 95;
      if (/\/integrations?|\/use-?cases?|\/customers?/.test(path)) score += 80;
    } else if (input.kind === "local_service") {
      if (/\/services?|\/treatments?|\/menu/.test(path)) score += 100;
      if (/\/pricing|\/prices?|\/packages?/.test(path)) score += 85;
      if (/\/locations?|\/areas?|\/contact|\/book/.test(path)) score += 70;
      if (/\/about|\/team/.test(path)) score += 50;
    }
    // Never specialised-json homepage again (already has core schema).
    try {
      if (new URL(url).pathname === "/" || new URL(url).pathname === "")
        score = 0;
    } catch {
      score = 0;
    }
    return { url, score };
  });
  return scored
    .filter((item) => item.score >= 50)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((item) => item.url);
}

function detectCurrency(text: string): string | null {
  if (/£|gbp|\buk\b/i.test(text)) return "GBP";
  if (/\$|usd/i.test(text)) return "USD";
  if (/€|eur/i.test(text)) return "EUR";
  return null;
}

function extractPriceNear(text: string): {
  price: string | null;
  salePrice: string | null;
  currency: string | null;
} {
  const currency = detectCurrency(text);
  const prices = [
    ...text.matchAll(/(?:£|\$|€)\s?\d+(?:[.,]\d{2})?/g),
  ].map((m) => m[0]!.replace(/\s+/g, ""));
  if (!prices.length) {
    const bare = text.match(
      /\b(?:from\s+)?(?:£|\$|€)?\s?\d+(?:[.,]\d{2})?\s*(?:\/\s*(?:mo|month|yr|year))?\b/i,
    );
    return {
      price: bare?.[0] ? clean(bare[0], 40) : null,
      salePrice: null,
      currency,
    };
  }
  return {
    price: prices[0] ?? null,
    salePrice: prices.length > 1 ? (prices[1] ?? null) : null,
    currency,
  };
}

function extractSku(text: string): string | null {
  const match = text.match(
    /\b(?:sku|item\s*#|product\s*code)[:\s#]*([A-Za-z0-9-]{3,32})\b/i,
  );
  return match?.[1] ? clean(match[1], 32) : null;
}

function extractAvailability(text: string): string | null {
  if (/\bin stock\b/i.test(text)) return "in_stock";
  if (/\bout of stock\b|sold out\b/i.test(text)) return "out_of_stock";
  if (/\bpre-?order\b/i.test(text)) return "preorder";
  if (/\bavailable\b/i.test(text)) return "available";
  return null;
}

/** Markdown / page heuristics for ecommerce product entities. */
export function extractEcommerceProductsFromPage(input: {
  url: string;
  title?: string | null;
  markdown?: string | null;
  pageType?: string;
}): EcommerceProductEntity[] {
  const markdown = input.markdown ?? "";
  if (!markdown.trim()) return [];
  const structured = extractStructuredFromPage({
    url: input.url,
    pageType: input.pageType ?? "product",
    markdown,
    title: input.title,
  });
  const products: EcommerceProductEntity[] = [];

  for (const product of structured.products) {
    const blob = `${product.name} ${product.description ?? ""} ${markdown.slice(0, 2_000)}`;
    const pricing = extractPriceNear(blob);
    products.push({
      name: product.name,
      url: product.sourceUrls[0] ?? input.url,
      description: product.description ?? null,
      price: pricing.price,
      currency: pricing.currency,
      salePrice: pricing.salePrice,
      category: null,
      variants: [],
      sku: extractSku(blob),
      availability: extractAvailability(blob),
      imageUrls: [],
      features: product.features.slice(0, 12),
      benefits: product.benefits.slice(0, 12),
      ingredientsMaterials: extractIngredients(markdown),
      useCases: structured.useCases.map((u) => u.value).slice(0, 8),
      collection: detectCollection(input.url, markdown),
      sourceUrl: product.sourceUrls[0] ?? input.url,
      confidence: product.confidenceScore,
    });
  }

  // Price-line products: "Mango Sachets — £12.00"
  for (const match of markdown.matchAll(
    /^#{1,4}\s+(.+?)\s*$[\r\n]+\s*((?:£|\$|€)\s?\d+(?:[.,]\d{2})?)/gm,
  )) {
    const name = clean(match[1] ?? "", 80);
    const price = clean(match[2] ?? "", 40);
    if (!name || name.length < 2) continue;
    if (/cart|login|menu|about|privacy|from the/i.test(name)) continue;
    if (products.some((p) => p.name.toLowerCase() === name.toLowerCase()))
      continue;
    products.push({
      name,
      url: input.url,
      description: null,
      price,
      currency: detectCurrency(price),
      salePrice: null,
      category: null,
      variants: [],
      sku: null,
      availability: extractAvailability(markdown),
      imageUrls: [],
      features: [],
      benefits: [],
      ingredientsMaterials: [],
      useCases: [],
      collection: detectCollection(input.url, markdown),
      sourceUrl: input.url,
      confidence: 0.62,
    });
  }

  return uniqueByName(products).slice(0, 40);
}

function extractIngredients(markdown: string): string[] {
  const section = markdown.match(
    /(?:ingredients?|materials?|made with|contains)[:\s]+([^\n]{8,200})/i,
  );
  if (!section?.[1]) return [];
  return uniqueStrings(
    section[1].split(/,|•|\||and/i).map((part) => part.trim()),
    12,
  );
}

function detectCollection(url: string, markdown: string): string | null {
  try {
    const path = new URL(url).pathname;
    const collection = path.match(/\/collections?\/([^/]+)/i)?.[1];
    if (collection) return clean(decodeURIComponent(collection).replace(/-/g, " "), 80);
  } catch {
    // ignore
  }
  const heading = markdown.match(
    /#+\s*(?:collection|shop|range)\s*[:\-]?\s*(.+)$/im,
  );
  return heading?.[1] ? clean(heading[1], 80) : null;
}

function uniqueByName<T extends { name: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = item.name.toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** SaaS markdown extraction across features/pricing/integrations pages. */
export function extractSaasIntelligenceFromPages(
  pages: Array<Pick<BusinessResearchPageResult, "finalUrl" | "markdown" | "title" | "pageType">>,
): SaasIntelligence {
  const features: SaasIntelligence["features"] = [];
  const integrations: string[] = [];
  const pricingPlans: SaasIntelligence["pricingPlans"] = [];
  const useCases: string[] = [];
  const targetCustomerTypes: string[] = [];
  const industries: string[] = [];
  const workflows: string[] = [];
  const comparisons: string[] = [];
  const securityClaims: string[] = [];
  const customerStories: string[] = [];
  const sourceUrls: string[] = [];
  let productName: string | null = null;
  let jobToBeDone: string | null = null;

  for (const page of pages) {
    const markdown = page.markdown ?? "";
    if (!markdown.trim()) continue;
    sourceUrls.push(page.finalUrl);
    const structured = extractStructuredFromPage({
      url: page.finalUrl,
      pageType: page.pageType,
      markdown,
      title: page.title,
    });

    if (!productName && page.title) {
      const title = clean(page.title, 80);
      if (title && !/pricing|features|login|blog/i.test(title))
        productName = title.split(/[|\-–—]/)[0]?.trim() || title;
    }

    for (const feature of structured.features) {
      features.push({
        value: feature.value,
        sourceUrl: feature.sourceUrl,
        confidence: feature.confidenceScore,
      });
    }
    for (const useCase of structured.useCases) {
      useCases.push(useCase.value);
    }
    for (const audience of structured.targetAudiences) {
      targetCustomerTypes.push(audience.value);
    }

    // Integrations
    for (const match of markdown.matchAll(
      /\b(?:integrat(?:es|ions?)?\s+with|works with|connects to)\s+([A-Za-z0-9][A-Za-z0-9 .,&/+-]{2,80})/gi,
    )) {
      integrations.push(...(match[1] ?? "").split(/,|and|&|\//));
    }
    if (/\/integrations?/i.test(page.finalUrl)) {
      for (const line of markdown.split(/\n/)) {
        const bullet = line.match(/^\s*[-*•]\s+([A-Za-z0-9][\w .&+-]{2,40})$/);
        if (bullet?.[1]) integrations.push(bullet[1]);
      }
    }

    // Pricing plans
    if (/pric|plan|package/i.test(page.finalUrl) || /#+\s*pricing/i.test(markdown)) {
      for (const match of markdown.matchAll(
        /#+\s*([A-Za-z][A-Za-z0-9 +/&-]{1,40})\s*[\r\n]+[^\n]{0,80}?((?:£|\$|€)\s?\d+(?:[.,]\d{2})?(?:\s*\/\s*(?:mo|month|yr|year|user))?)/gi,
      )) {
        pricingPlans.push({
          name: clean(match[1] ?? "", 60),
          price: clean(match[2] ?? "", 40),
          billingPeriod: /mo|month/i.test(match[2] ?? "")
            ? "month"
            : /yr|year/i.test(match[2] ?? "")
              ? "year"
              : null,
          sourceUrl: page.finalUrl,
        });
      }
      // Fallback: plan name on heading, price nearby
      for (const match of markdown.matchAll(
        /\b(Free|Starter|Basic|Pro|Professional|Business|Enterprise|Growth|Scale)\b[^\n]{0,40}((?:£|\$|€)\s?\d+(?:[.,]\d{2})?)?/gi,
      )) {
        const name = clean(match[1] ?? "", 40);
        if (!name) continue;
        if (pricingPlans.some((p) => p.name.toLowerCase() === name.toLowerCase()))
          continue;
        pricingPlans.push({
          name,
          price: match[2] ? clean(match[2], 40) : null,
          billingPeriod: null,
          sourceUrl: page.finalUrl,
        });
      }
    }

    // Security / compliance
    for (const match of markdown.matchAll(
      /\b(SOC\s?2|ISO\s?27001|GDPR|HIPAA|CCPA|SSO|SAML|encryption|encrypted|penetration test(?:ed|ing)?|data residency)[^.!\n]{0,80}/gi,
    )) {
      securityClaims.push(clean(match[0] ?? "", 160));
    }

    // Job to be done / hero
    if (!jobToBeDone) {
      const jtbd = markdown.match(
        /\b(?:built for|helps? (?:you|teams?)|so you can|designed to)\s+([^.!\n]{15,140})/i,
      );
      if (jtbd?.[0]) jobToBeDone = clean(jtbd[0], 180);
    }

    // Comparisons
    for (const match of markdown.matchAll(
      /\b(?:vs\.?|versus|compared to|alternative to)\s+([A-Za-z0-9][A-Za-z0-9 .&-]{2,40})/gi,
    )) {
      comparisons.push(clean(match[0] ?? "", 80));
    }

    // Industries / workflows
    for (const match of markdown.matchAll(
      /\b(?:for|built for)\s+(agencies|retailers|startups|enterprises|marketers|founders|e-?commerce teams|sales teams)[^.!\n]{0,40}/gi,
    )) {
      industries.push(clean(match[1] ?? "", 60));
      targetCustomerTypes.push(clean(match[0] ?? "", 80));
    }
    for (const match of markdown.matchAll(
      /\b(?:workflow|pipeline|process):\s*([^\n]{8,100})/gi,
    )) {
      workflows.push(clean(match[1] ?? "", 100));
    }

    // Customer stories
    if (/customer|case[- ]?stud|success/i.test(page.finalUrl)) {
      const lead = markdown
        .replace(/[#>*_`]/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 280);
      if (lead.length > 40) customerStories.push(lead);
    }
  }

  return {
    productName,
    jobToBeDone,
    features: uniqueByValue(features).slice(0, 40),
    integrations: uniqueStrings(integrations, 30),
    pricingPlans: uniqueByName(pricingPlans).slice(0, 12),
    useCases: uniqueStrings(useCases, 20),
    targetCustomerTypes: uniqueStrings(targetCustomerTypes, 12),
    industries: uniqueStrings(industries, 12),
    workflows: uniqueStrings(workflows, 12),
    comparisons: uniqueStrings(comparisons, 12),
    securityClaims: uniqueStrings(securityClaims, 12),
    customerStories: uniqueStrings(customerStories, 8),
    sourceUrls: [...new Set(sourceUrls)].slice(0, 20),
  };
}

function uniqueByValue<T extends { value: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = item.value.toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Local / beauty / agency service extraction. */
export function extractLocalServiceIntelligenceFromPages(
  pages: Array<Pick<BusinessResearchPageResult, "finalUrl" | "markdown" | "title" | "pageType" | "links">>,
): LocalServiceIntelligence {
  const services: LocalServiceIntelligence["services"] = [];
  const serviceAreas: string[] = [];
  const openingHours: string[] = [];
  const bookingLinks: string[] = [];
  const team: string[] = [];
  const localDifferentiators: string[] = [];
  const sourceUrls: string[] = [];
  let location: string | null = null;
  let hasBeforeAfterEvidence = false;

  for (const page of pages) {
    const markdown = page.markdown ?? "";
    if (!markdown.trim()) continue;
    sourceUrls.push(page.finalUrl);
    const structured = extractStructuredFromPage({
      url: page.finalUrl,
      pageType: page.pageType,
      markdown,
      title: page.title,
    });

    for (const service of structured.services) {
      const pricing = extractPriceNear(
        `${service.name} ${service.description ?? ""}`,
      );
      services.push({
        name: service.name,
        description: service.description ?? null,
        price: pricing.price,
        sourceUrl: service.sourceUrls[0] ?? page.finalUrl,
        confidence: service.confidenceScore,
      });
    }

    for (const loc of structured.locations) {
      if (!location) location = loc.value;
      serviceAreas.push(loc.value);
    }

    // Service areas
    for (const match of markdown.matchAll(
      /\b(?:serving|we cover|service areas?|areas? (?:we |we )?cover|based in|located in)\s+([A-Za-z][A-Za-z0-9 ,.-]{2,80})/gi,
    )) {
      serviceAreas.push(clean(match[1] ?? "", 80));
      if (!location) location = clean(match[1] ?? "", 80);
    }

    // Opening hours
    for (const match of markdown.matchAll(
      /\b(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)[a-z]*\s*[:\-–—]\s*\d{1,2}(?::\d{2})?\s*(?:am|pm)?\s*[-–—to]+\s*\d{1,2}(?::\d{2})?\s*(?:am|pm)?/gi,
    )) {
      openingHours.push(clean(match[0] ?? "", 80));
    }
    for (const match of markdown.matchAll(
      /\b(?:open(?:ing)? hours?|hours)\s*[:\-]\s*([^\n]{5,80})/gi,
    )) {
      openingHours.push(clean(match[1] ?? "", 80));
    }

    // Booking links
    for (const link of page.links ?? []) {
      if (
        /book|booking|appoint|calendly|acuity|fresha|treatwell|resy|opentable/i.test(
          link.url,
        )
      ) {
        bookingLinks.push(link.url);
      }
    }
    for (const match of markdown.matchAll(
      /\((https?:\/\/[^)\s]*(?:book|booking|appoint|calendly)[^)\s]*)\)/gi,
    )) {
      if (match[1]) bookingLinks.push(match[1]);
    }

    // Team
    if (/\/team|\/about|our team/i.test(page.finalUrl + markdown.slice(0, 200))) {
      for (const match of markdown.matchAll(
        /^#{2,4}\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2})\s*$/gm,
      )) {
        const name = clean(match[1] ?? "", 60);
        if (
          name &&
          !/about|team|our|services|contact|menu|home/i.test(name) &&
          name.split(/\s+/).length <= 3
        ) {
          team.push(name);
        }
      }
    }

    for (const vp of structured.valuePropositions) {
      localDifferentiators.push(vp.value);
    }

    if (
      /before\s*[&\/-]\s*after|before and after|transformation/i.test(markdown)
    ) {
      hasBeforeAfterEvidence = true;
    }
  }

  return {
    services: uniqueByName(services).slice(0, 40),
    serviceAreas: uniqueStrings(serviceAreas, 16),
    location,
    openingHours: uniqueStrings(openingHours, 14),
    bookingLinks: [...new Set(bookingLinks)].slice(0, 8),
    team: uniqueStrings(team, 16),
    localDifferentiators: uniqueStrings(localDifferentiators, 12),
    hasBeforeAfterEvidence,
    sourceUrls: [...new Set(sourceUrls)].slice(0, 20),
  };
}

/** Merge Firecrawl specialised JSON payload into ecommerce products. */
export function mergeEcommerceFirecrawlJson(
  value: unknown,
  sourceUrl: string,
): EcommerceProductEntity[] {
  if (!value || typeof value !== "object") return [];
  const products = (value as { products?: unknown }).products;
  if (!Array.isArray(products)) return [];
  return products
    .flatMap((raw) => {
      if (!raw || typeof raw !== "object") return [];
      const record = raw as Record<string, unknown>;
      const name =
        typeof record.name === "string" ? clean(record.name, 80) : "";
      if (!name) return [];
      const str = (key: string) =>
        typeof record[key] === "string" ? clean(String(record[key]), 240) : null;
      const list = (key: string) =>
        Array.isArray(record[key])
          ? uniqueStrings(
              record[key].filter((item): item is string => typeof item === "string"),
              16,
            )
          : [];
      return [
        {
          name,
          url: str("url") || sourceUrl,
          description: str("description"),
          price: str("price"),
          currency: str("currency"),
          salePrice: str("sale_price"),
          category: str("category"),
          variants: list("variants"),
          sku: str("sku"),
          availability: str("availability"),
          imageUrls: list("image_urls"),
          features: list("features"),
          benefits: list("benefits"),
          ingredientsMaterials: list("ingredients_materials"),
          useCases: list("use_cases"),
          collection: str("collection"),
          sourceUrl,
          confidence: 0.78,
        } satisfies EcommerceProductEntity,
      ];
    })
    .slice(0, 40);
}

export function mergeSaasFirecrawlJson(
  value: unknown,
  sourceUrl: string,
): Partial<SaasIntelligence> {
  if (!value || typeof value !== "object") return {};
  const record = value as Record<string, unknown>;
  const str = (key: string) =>
    typeof record[key] === "string" ? clean(String(record[key]), 200) : null;
  const list = (key: string) =>
    Array.isArray(record[key])
      ? uniqueStrings(
          record[key].filter((item): item is string => typeof item === "string"),
          30,
        )
      : [];
  const pricingPlans: SaasIntelligence["pricingPlans"] = [];
  if (Array.isArray(record.pricing_plans)) {
    for (const plan of record.pricing_plans) {
      if (!plan || typeof plan !== "object") continue;
      const p = plan as Record<string, unknown>;
      const name = typeof p.name === "string" ? clean(p.name, 60) : "";
      if (!name) continue;
      pricingPlans.push({
        name,
        price: typeof p.price === "string" ? clean(p.price, 40) : null,
        billingPeriod:
          typeof p.billing_period === "string"
            ? clean(p.billing_period, 20)
            : null,
        sourceUrl,
      });
    }
  }
  return {
    productName: str("product_name"),
    jobToBeDone: str("job_to_be_done"),
    features: list("features").map((value) => ({
      value,
      sourceUrl,
      confidence: 0.75,
    })),
    integrations: list("integrations"),
    pricingPlans,
    useCases: list("use_cases"),
    targetCustomerTypes: list("target_customer_types"),
    industries: list("industries"),
    workflows: list("workflows"),
    comparisons: list("comparisons"),
    securityClaims: list("security_compliance_claims"),
    customerStories: list("customer_stories"),
    sourceUrls: [sourceUrl],
  };
}

export function mergeLocalFirecrawlJson(
  value: unknown,
  sourceUrl: string,
): Partial<LocalServiceIntelligence> {
  if (!value || typeof value !== "object") return {};
  const record = value as Record<string, unknown>;
  const str = (key: string) =>
    typeof record[key] === "string" ? clean(String(record[key]), 200) : null;
  const list = (key: string) =>
    Array.isArray(record[key])
      ? uniqueStrings(
          record[key].filter((item): item is string => typeof item === "string"),
          30,
        )
      : [];
  const services: LocalServiceIntelligence["services"] = [];
  if (Array.isArray(record.services)) {
    for (const raw of record.services) {
      if (!raw || typeof raw !== "object") continue;
      const s = raw as Record<string, unknown>;
      const name = typeof s.name === "string" ? clean(s.name, 80) : "";
      if (!name) continue;
      services.push({
        name,
        description:
          typeof s.description === "string" ? clean(s.description, 240) : null,
        price: typeof s.price === "string" ? clean(s.price, 40) : null,
        sourceUrl,
        confidence: 0.75,
      });
    }
  }
  return {
    services,
    serviceAreas: list("service_areas"),
    location: str("location"),
    openingHours: list("opening_hours"),
    bookingLinks: list("booking_links"),
    team: list("team"),
    localDifferentiators: list("local_differentiators"),
    hasBeforeAfterEvidence: record.has_before_after_evidence === true,
    sourceUrls: [sourceUrl],
  };
}

/**
 * Build specialised intelligence from scanned pages + optional Firecrawl JSON.
 */
export function buildSpecialisedIntelligence(input: {
  businessTypeHint?: string | null;
  pages: Array<
    Pick<
      BusinessResearchPageResult,
      "finalUrl" | "markdown" | "title" | "pageType" | "links"
    >
  >;
  /** Optional specialised Firecrawl JSON payloads keyed by page URL. */
  specialisedJsonByUrl?: Record<string, { kind: string; data: unknown }>;
  structuredExtraction?: PageStructuredExtraction | null;
}): SpecialisedIntelligence {
  const kind = specialisedKindFromBusinessType(input.businessTypeHint);
  const pages = input.pages;

  let ecommerceProducts: EcommerceProductEntity[] = [];
  if (kind === "ecommerce" || kind === "hospitality" || kind === "general") {
    for (const page of pages) {
      ecommerceProducts.push(
        ...extractEcommerceProductsFromPage({
          url: page.finalUrl,
          title: page.title,
          markdown: page.markdown,
          pageType: page.pageType,
        }),
      );
    }
  }

  let saas = kind === "saas" ? extractSaasIntelligenceFromPages(pages) : null;
  let local =
    kind === "local_service" || kind === "hospitality"
      ? extractLocalServiceIntelligenceFromPages(pages)
      : null;

  // Merge Firecrawl specialised JSON overlays.
  for (const [url, payload] of Object.entries(input.specialisedJsonByUrl ?? {})) {
    if (payload.kind === "ecommerce") {
      ecommerceProducts.push(...mergeEcommerceFirecrawlJson(payload.data, url));
    } else if (payload.kind === "saas") {
      const partial = mergeSaasFirecrawlJson(payload.data, url);
      saas = saas
        ? {
            ...saas,
            productName: partial.productName || saas.productName,
            jobToBeDone: partial.jobToBeDone || saas.jobToBeDone,
            features: [
              ...saas.features,
              ...(partial.features ?? []),
            ].slice(0, 40),
            integrations: uniqueStrings(
              [...saas.integrations, ...(partial.integrations ?? [])],
              30,
            ),
            pricingPlans: uniqueByName([
              ...saas.pricingPlans,
              ...(partial.pricingPlans ?? []),
            ]).slice(0, 12),
            useCases: uniqueStrings(
              [...saas.useCases, ...(partial.useCases ?? [])],
              20,
            ),
            targetCustomerTypes: uniqueStrings(
              [
                ...saas.targetCustomerTypes,
                ...(partial.targetCustomerTypes ?? []),
              ],
              12,
            ),
            industries: uniqueStrings(
              [...saas.industries, ...(partial.industries ?? [])],
              12,
            ),
            workflows: uniqueStrings(
              [...saas.workflows, ...(partial.workflows ?? [])],
              12,
            ),
            comparisons: uniqueStrings(
              [...saas.comparisons, ...(partial.comparisons ?? [])],
              12,
            ),
            securityClaims: uniqueStrings(
              [...saas.securityClaims, ...(partial.securityClaims ?? [])],
              12,
            ),
            customerStories: uniqueStrings(
              [...saas.customerStories, ...(partial.customerStories ?? [])],
              8,
            ),
            sourceUrls: [
              ...new Set([...saas.sourceUrls, ...(partial.sourceUrls ?? [])]),
            ],
          }
        : ({
            productName: partial.productName ?? null,
            jobToBeDone: partial.jobToBeDone ?? null,
            features: partial.features ?? [],
            integrations: partial.integrations ?? [],
            pricingPlans: partial.pricingPlans ?? [],
            useCases: partial.useCases ?? [],
            targetCustomerTypes: partial.targetCustomerTypes ?? [],
            industries: partial.industries ?? [],
            workflows: partial.workflows ?? [],
            comparisons: partial.comparisons ?? [],
            securityClaims: partial.securityClaims ?? [],
            customerStories: partial.customerStories ?? [],
            sourceUrls: partial.sourceUrls ?? [url],
          } satisfies SaasIntelligence);
    } else if (payload.kind === "local_service") {
      const partial = mergeLocalFirecrawlJson(payload.data, url);
      local = local
        ? {
            ...local,
            services: uniqueByName([
              ...local.services,
              ...(partial.services ?? []),
            ]).slice(0, 40),
            serviceAreas: uniqueStrings(
              [...local.serviceAreas, ...(partial.serviceAreas ?? [])],
              16,
            ),
            location: partial.location || local.location,
            openingHours: uniqueStrings(
              [...local.openingHours, ...(partial.openingHours ?? [])],
              14,
            ),
            bookingLinks: [
              ...new Set([
                ...local.bookingLinks,
                ...(partial.bookingLinks ?? []),
              ]),
            ].slice(0, 8),
            team: uniqueStrings([...local.team, ...(partial.team ?? [])], 16),
            localDifferentiators: uniqueStrings(
              [
                ...local.localDifferentiators,
                ...(partial.localDifferentiators ?? []),
              ],
              12,
            ),
            hasBeforeAfterEvidence:
              local.hasBeforeAfterEvidence ||
              Boolean(partial.hasBeforeAfterEvidence),
            sourceUrls: [
              ...new Set([...local.sourceUrls, ...(partial.sourceUrls ?? [])]),
            ],
          }
        : ({
            services: partial.services ?? [],
            serviceAreas: partial.serviceAreas ?? [],
            location: partial.location ?? null,
            openingHours: partial.openingHours ?? [],
            bookingLinks: partial.bookingLinks ?? [],
            team: partial.team ?? [],
            localDifferentiators: partial.localDifferentiators ?? [],
            hasBeforeAfterEvidence: Boolean(partial.hasBeforeAfterEvidence),
            sourceUrls: partial.sourceUrls ?? [url],
          } satisfies LocalServiceIntelligence);
    }
  }

  ecommerceProducts = uniqueByName(ecommerceProducts).slice(0, 40);

  // For general, still expose products if found.
  const ecommerce =
    ecommerceProducts.length > 0
      ? { products: ecommerceProducts }
      : kind === "ecommerce"
        ? { products: [] }
        : null;

  if (kind === "local_service" && !local) {
    local = extractLocalServiceIntelligenceFromPages(pages);
  }

  return {
    kind,
    ecommerce,
    saas: kind === "saas" ? saas : saas,
    local:
      kind === "local_service" || kind === "hospitality" ? local : local,
    summary: {
      productCount: ecommerceProducts.length,
      serviceCount: local?.services.length ?? 0,
      featureCount: saas?.features.length ?? 0,
      pricingPlanCount: saas?.pricingPlans.length ?? 0,
      locationSignals:
        (local?.serviceAreas.length ?? 0) + (local?.location ? 1 : 0),
    },
  };
}
