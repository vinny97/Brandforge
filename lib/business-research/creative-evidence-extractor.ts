/**
 * First-party Creative Evidence Extractor.
 *
 * Firecrawl / markdown structured extraction finds raw site evidence.
 * This module turns it into reusable creative evidence with source attribution.
 *
 * source_scope is always FIRST_PARTY for customer-site evidence.
 * External sources must never flow through this path silently.
 */

import { createHash } from "node:crypto";
import type { BusinessResearchResult } from "./contracts";
import type {
  PageStructuredExtraction,
  WebsiteContentOpportunity,
} from "./structured-extraction";

export const creativeEvidenceSourceScopes = [
  "FIRST_PARTY",
  "EXTERNAL",
] as const;
export type CreativeEvidenceSourceScope =
  (typeof creativeEvidenceSourceScopes)[number];

export const creativeEvidenceTypes = [
  "FAQ",
  "TESTIMONIAL",
  "CASE_STUDY",
  "PRODUCT_BENEFIT",
  "FEATURE",
  "USE_CASE",
  "OBJECTION",
  "FOUNDER_STORY",
  "BRAND_BELIEF",
  "COMPARISON",
  "EDUCATIONAL",
  "HOW_TO",
  "STATISTIC_CLAIM",
  "OFFER",
  "PRODUCT",
  "SERVICE",
  "LOCATION",
  "BRAND_TERM",
  "DIFFERENTIATOR",
  "CLAIM",
] as const;
export type CreativeEvidenceType = (typeof creativeEvidenceTypes)[number];

export type CreativeEvidenceItem = {
  type: CreativeEvidenceType;
  topic: string;
  content: string;
  sourceUrl: string;
  sourcePageType?: string;
  sourceExcerpt?: string;
  sourceScope: CreativeEvidenceSourceScope;
  safeForContent: boolean;
  confidence: number;
  key: string;
  metadata?: Record<string, unknown>;
};

export type CreativeEvidencePack = {
  items: CreativeEvidenceItem[];
  byType: Partial<Record<CreativeEvidenceType, CreativeEvidenceItem[]>>;
  firstPartyCount: number;
  safeForContentCount: number;
};

function clean(value: string, max = 400) {
  return value.replace(/\s+/g, " ").trim().slice(0, max);
}

function evidenceKey(type: CreativeEvidenceType, topic: string, content: string) {
  const digest = createHash("sha256")
    .update(`${type}|${topic.toLowerCase()}|${content.toLowerCase()}`)
    .digest("hex")
    .slice(0, 16);
  return `${type.toLowerCase()}:${digest}`;
}

function uniqueItems(items: CreativeEvidenceItem[]) {
  const seen = new Set<string>();
  return items.filter((item) => {
    if (seen.has(item.key)) return false;
    seen.add(item.key);
    return true;
  });
}

function item(input: {
  type: CreativeEvidenceType;
  topic: string;
  content: string;
  sourceUrl: string;
  sourcePageType?: string;
  sourceExcerpt?: string;
  confidence: number;
  safeForContent?: boolean;
  metadata?: Record<string, unknown>;
}): CreativeEvidenceItem | null {
  const topic = clean(input.topic, 160);
  const content = clean(input.content, 800);
  if (!topic || !content || content.length < 8) return null;
  // Never treat nav / legal chrome as creative evidence.
  if (
    /privacy|terms of|cookie|sign in|log in|add to cart|copyright/i.test(
      content,
    )
  )
    return null;

  const confidence = Math.max(0, Math.min(1, input.confidence));
  // Testimonials need customer review before marketing use unless already flagged.
  const safeForContent =
    input.safeForContent ??
    (input.type !== "TESTIMONIAL" &&
      input.type !== "STATISTIC_CLAIM" &&
      confidence >= 0.45);

  return {
    type: input.type,
    topic,
    content,
    sourceUrl: input.sourceUrl,
    sourcePageType: input.sourcePageType,
    sourceExcerpt: input.sourceExcerpt
      ? clean(input.sourceExcerpt, 280)
      : undefined,
    sourceScope: "FIRST_PARTY",
    safeForContent,
    confidence,
    key: evidenceKey(input.type, topic, content),
    metadata: input.metadata,
  };
}

/**
 * Pull founder / about story snippets from about-page markdown.
 */
export function extractFounderStoryEvidence(
  markdown: string,
  sourceUrl: string,
): CreativeEvidenceItem[] {
  const plain = markdown
    .replace(/!\[[^\]]*]\([^)]+\)/g, " ")
    .replace(/\[[^\]]*]\([^)]+\)/g, "$1")
    .replace(/[#>*_`]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (plain.length < 80) return [];
  const items: CreativeEvidenceItem[] = [];
  for (const match of plain.matchAll(
    /\b(?:founded|started|our story|we began|i started|we opened)[^.!?]{20,220}[.!?]/gi,
  )) {
    const content = clean(match[0] ?? "", 280);
    const built = item({
      type: "FOUNDER_STORY",
      topic: "Founder / brand story",
      content,
      sourceUrl,
      sourcePageType: "about",
      sourceExcerpt: content,
      confidence: 0.62,
      safeForContent: true,
    });
    if (built) items.push(built);
    if (items.length >= 3) break;
  }
  return items;
}

/**
 * How-to / educational steps from FAQ-like or guide pages.
 */
export function extractHowToEvidence(
  markdown: string,
  sourceUrl: string,
): CreativeEvidenceItem[] {
  const lines = markdown.split(/\r?\n/);
  const items: CreativeEvidenceItem[] = [];
  let heading = "";
  for (const line of lines) {
    const h = line.match(/^#{1,3}\s+(.+)$/);
    if (h) {
      heading = clean(h[1] ?? "", 120);
      continue;
    }
    if (!/how to|step\s+\d|guide|tips?/i.test(heading)) continue;
    const bullet = line.match(/^\s*(?:[-*•]|\d+[.)])\s+(.+)$/);
    if (!bullet?.[1]) continue;
    const step = clean(bullet[1], 200);
    if (step.length < 12) continue;
    const built = item({
      type: "HOW_TO",
      topic: heading || "How to",
      content: step,
      sourceUrl,
      sourceExcerpt: step,
      confidence: 0.55,
      safeForContent: true,
      metadata: { heading },
    });
    if (built) items.push(built);
    if (items.length >= 12) break;
  }
  return items;
}

/**
 * Statistics / numeric claims — stored as CLAIM evidence, not auto-safe.
 */
export function extractStatisticClaims(
  markdown: string,
  sourceUrl: string,
): CreativeEvidenceItem[] {
  const plain = markdown
    .replace(/!\[[^\]]*]\([^)]+\)/g, " ")
    .replace(/\[[^\]]*]\([^)]+\)/g, "$1")
    .replace(/[#>*_`]/g, " ")
    .replace(/\s+/g, " ");
  const items: CreativeEvidenceItem[] = [];
  for (const match of plain.matchAll(
    /\b(?:\d{1,3}(?:,\d{3})*(?:\.\d+)?%|\d+\+?\s+(?:customers?|clients?|businesses|reviews?|orders?))[^.!?]{0,100}[.!?]?/gi,
  )) {
    const content = clean(match[0] ?? "", 200);
    if (content.length < 8) continue;
    const built = item({
      type: "STATISTIC_CLAIM",
      topic: "Statistic / claim",
      content,
      sourceUrl,
      sourceExcerpt: content,
      confidence: 0.5,
      // Claims need customer confirmation before marketing use.
      safeForContent: false,
    });
    if (built) items.push(built);
    if (items.length >= 8) break;
  }
  return items;
}

function fromStructured(
  structured: PageStructuredExtraction,
  pageType?: string,
): CreativeEvidenceItem[] {
  const out: CreativeEvidenceItem[] = [];

  for (const faq of structured.faqs) {
    const built = item({
      type: "FAQ",
      topic: faq.question,
      content: faq.answer,
      sourceUrl: faq.sourceUrl,
      sourcePageType: pageType,
      sourceExcerpt: faq.answer,
      confidence: faq.confidenceScore,
      safeForContent: true,
      metadata: { category: faq.category ?? null },
    });
    if (built) out.push(built);
    // Pricing / comparison FAQs can also be objection answers.
    if (faq.category === "objection" || faq.category === "comparison") {
      const objection = item({
        type: "OBJECTION",
        topic: faq.question,
        content: faq.answer,
        sourceUrl: faq.sourceUrl,
        sourcePageType: pageType,
        confidence: faq.confidenceScore * 0.9,
        safeForContent: true,
      });
      if (objection) out.push(objection);
    }
  }

  for (const testimonial of structured.testimonials) {
    const built = item({
      type: "TESTIMONIAL",
      topic: testimonial.customerName
        ? `Testimonial — ${testimonial.customerName}`
        : "Customer testimonial",
      content: testimonial.quote,
      sourceUrl: testimonial.sourceUrl,
      sourcePageType: pageType,
      sourceExcerpt: testimonial.quote,
      confidence: testimonial.confidenceScore,
      safeForContent: testimonial.verifiedForMarketingUse,
      metadata: {
        customerName: testimonial.customerName ?? null,
        verifiedForMarketingUse: testimonial.verifiedForMarketingUse,
      },
    });
    if (built) out.push(built);
  }

  for (const feature of structured.features) {
    const built = item({
      type: "FEATURE",
      topic: "Feature",
      content: feature.value,
      sourceUrl: feature.sourceUrl,
      sourcePageType: pageType,
      sourceExcerpt: feature.sourceText ?? feature.value,
      confidence: feature.confidenceScore,
      safeForContent: true,
    });
    if (built) out.push(built);
  }

  for (const benefit of structured.benefits) {
    const built = item({
      type: "PRODUCT_BENEFIT",
      topic: "Benefit",
      content: benefit.value,
      sourceUrl: benefit.sourceUrl,
      sourcePageType: pageType,
      sourceExcerpt: benefit.sourceText ?? benefit.value,
      confidence: benefit.confidenceScore,
      safeForContent: true,
    });
    if (built) out.push(built);
  }

  for (const useCase of structured.useCases) {
    const built = item({
      type: "USE_CASE",
      topic: "Use case",
      content: useCase.value,
      sourceUrl: useCase.sourceUrl,
      sourcePageType: pageType,
      confidence: useCase.confidenceScore,
      safeForContent: true,
    });
    if (built) out.push(built);
  }

  for (const offer of structured.offers) {
    const built = item({
      type: "OFFER",
      topic: "Offer / promotion",
      content: offer.value,
      sourceUrl: offer.sourceUrl,
      sourcePageType: pageType,
      confidence: offer.confidenceScore,
      // Offers go stale; keep proposed until confirmed.
      safeForContent: false,
    });
    if (built) out.push(built);
  }

  for (const product of structured.products) {
    const built = item({
      type: "PRODUCT",
      topic: product.name,
      content: product.description?.trim() || product.name,
      sourceUrl: product.sourceUrls[0] ?? "",
      sourcePageType: pageType ?? "product",
      confidence: product.confidenceScore,
      safeForContent: true,
      metadata: { name: product.name },
    });
    if (built && built.sourceUrl) out.push(built);
  }

  for (const service of structured.services) {
    const built = item({
      type: "SERVICE",
      topic: service.name,
      content: service.description?.trim() || service.name,
      sourceUrl: service.sourceUrls[0] ?? "",
      sourcePageType: pageType ?? "service",
      confidence: service.confidenceScore,
      safeForContent: true,
      metadata: { name: service.name },
    });
    if (built && built.sourceUrl) out.push(built);
  }

  for (const location of structured.locations) {
    const built = item({
      type: "LOCATION",
      topic: "Location / market",
      content: location.value,
      sourceUrl: location.sourceUrl,
      sourcePageType: pageType,
      confidence: location.confidenceScore,
      safeForContent: true,
    });
    if (built) out.push(built);
  }

  for (const vp of structured.valuePropositions) {
    const built = item({
      type: "BRAND_BELIEF",
      topic: "Value proposition",
      content: vp.value,
      sourceUrl: vp.sourceUrl,
      sourcePageType: pageType,
      confidence: vp.confidenceScore,
      safeForContent: true,
    });
    if (built) out.push(built);
  }

  return out;
}

function fromOpportunities(
  opportunities: WebsiteContentOpportunity[],
): CreativeEvidenceItem[] {
  return opportunities.flatMap((opportunity) => {
    const typeMap: Partial<
      Record<WebsiteContentOpportunity["opportunityType"], CreativeEvidenceType>
    > = {
      FAQ: "FAQ",
      TESTIMONIAL: "TESTIMONIAL",
      FEATURE: "FEATURE",
      BENEFIT: "PRODUCT_BENEFIT",
      OFFER: "OFFER",
      USE_CASE: "USE_CASE",
      OBJECTION: "OBJECTION",
      PRODUCT: "PRODUCT",
      SERVICE: "SERVICE",
      PROOF: "TESTIMONIAL",
      PROCESS: "HOW_TO",
    };
    const type = typeMap[opportunity.opportunityType] ?? "EDUCATIONAL";
    const built = item({
      type,
      topic: opportunity.title,
      content: opportunity.summary,
      sourceUrl: opportunity.sourceUrls[0] ?? "",
      confidence: opportunity.evidenceConfidence,
      safeForContent: type !== "OFFER" && type !== "TESTIMONIAL",
      metadata: {
        opportunityType: opportunity.opportunityType,
        relevanceScore: opportunity.relevanceScore,
      },
    });
    return built && built.sourceUrl ? [built] : [];
  });
}

function fromFirecrawlFacts(
  facts: NonNullable<BusinessResearchResult["firecrawlStructuredFacts"]>,
): CreativeEvidenceItem[] {
  const sourceUrl = facts.sourceUrl;
  const out: CreativeEvidenceItem[] = [];

  for (const product of facts.products) {
    const built = item({
      type: "PRODUCT",
      topic: product.name,
      content: product.description?.trim() || product.name,
      sourceUrl,
      confidence: 0.72,
      safeForContent: true,
    });
    if (built) out.push(built);
  }
  for (const service of facts.services) {
    const built = item({
      type: "SERVICE",
      topic: service.name,
      content: service.description?.trim() || service.name,
      sourceUrl,
      confidence: 0.72,
      safeForContent: true,
    });
    if (built) out.push(built);
  }
  for (const feature of facts.features) {
    const built = item({
      type: "FEATURE",
      topic: "Feature",
      content: feature,
      sourceUrl,
      confidence: 0.7,
      safeForContent: true,
    });
    if (built) out.push(built);
  }
  for (const value of facts.keyDifferentiators) {
    const built = item({
      type: "DIFFERENTIATOR",
      topic: "Key differentiator",
      content: value,
      sourceUrl,
      confidence: 0.68,
      safeForContent: true,
    });
    if (built) out.push(built);
  }
  for (const value of facts.claims) {
    const built = item({
      type: "CLAIM",
      topic: "Brand claim",
      content: value,
      sourceUrl,
      confidence: 0.55,
      safeForContent: false,
    });
    if (built) out.push(built);
  }
  for (const value of facts.offers) {
    const built = item({
      type: "OFFER",
      topic: "Offer / promotion",
      content: value,
      sourceUrl,
      confidence: 0.6,
      safeForContent: false,
    });
    if (built) out.push(built);
  }
  for (const value of facts.faqTopics) {
    const built = item({
      type: "FAQ",
      topic: value,
      content: value,
      sourceUrl,
      confidence: 0.45,
      safeForContent: true,
    });
    if (built) out.push(built);
  }
  for (const testimonial of facts.testimonials) {
    const built = item({
      type: "TESTIMONIAL",
      topic: testimonial.source
        ? `Testimonial — ${testimonial.source}`
        : "Customer testimonial",
      content: testimonial.quote,
      sourceUrl,
      confidence: 0.6,
      safeForContent: false,
      metadata: { source: testimonial.source ?? null },
    });
    if (built) out.push(built);
  }
  for (const location of facts.locations) {
    const built = item({
      type: "LOCATION",
      topic: "Location / market",
      content: location,
      sourceUrl,
      confidence: 0.7,
      safeForContent: true,
    });
    if (built) out.push(built);
  }
  for (const term of facts.brandTerms) {
    const built = item({
      type: "BRAND_TERM",
      topic: "Brand terminology",
      content: term,
      sourceUrl,
      confidence: 0.55,
      safeForContent: true,
    });
    if (built) out.push(built);
  }
  for (const topic of facts.contentTopics) {
    const built = item({
      type: "EDUCATIONAL",
      topic: "Content topic",
      content: topic,
      sourceUrl,
      confidence: 0.5,
      safeForContent: true,
    });
    if (built) out.push(built);
  }

  return out;
}

/**
 * Build a first-party creative evidence pack from a full research result.
 */
export function extractCreativeEvidence(
  result: Pick<
    BusinessResearchResult,
    "pages" | "structuredExtraction" | "firecrawlStructuredFacts" | "canonicalUrl"
  >,
): CreativeEvidencePack {
  const items: CreativeEvidenceItem[] = [];

  // Prefer merged structured extraction when present.
  if (result.structuredExtraction) {
    items.push(
      ...fromStructured({
        products: [],
        services: [],
        features: result.structuredExtraction.features.map((f) => ({
          value: f.value,
          sourceUrl: f.sourceUrl,
          confidenceScore: f.confidenceScore,
          extractionMethod: "structured",
        })),
        benefits: result.structuredExtraction.benefits.map((f) => ({
          value: f.value,
          sourceUrl: f.sourceUrl,
          confidenceScore: f.confidenceScore,
          extractionMethod: "structured",
        })),
        valuePropositions: result.structuredExtraction.valuePropositions.map(
          (f) => ({
            value: f.value,
            sourceUrl: f.sourceUrl,
            confidenceScore: f.confidenceScore,
            extractionMethod: "structured",
          }),
        ),
        faqs: result.structuredExtraction.faqs,
        testimonials: result.structuredExtraction.testimonials,
        offers: result.structuredExtraction.offers,
        targetAudiences: [],
        useCases: [],
        locations: [],
        extractionConfidence:
          result.structuredExtraction.extractionConfidence,
      }),
    );
    items.push(
      ...fromOpportunities(
        result.structuredExtraction.contentOpportunities.map((item) => ({
          title: item.title,
          summary: item.summary,
          opportunityType:
            item.opportunityType as WebsiteContentOpportunity["opportunityType"],
          sourceUrls: item.sourceUrls,
          recommendedFormats: ["STATIC" as const],
          relevanceScore: item.relevanceScore,
          evidenceConfidence: 0.55,
        })),
      ),
    );
  }

  // Page-level markdown enrichment (founder story, how-to, stats).
  for (const page of result.pages) {
    const markdown = page.markdown ?? "";
    if (!markdown) continue;
    const pathType = page.pageType?.toLowerCase() ?? "other";
    if (pathType === "about" || pathType === "homepage" || pathType === "home") {
      items.push(...extractFounderStoryEvidence(markdown, page.finalUrl));
    }
    if (
      pathType === "faq" ||
      pathType === "other" ||
      /faq|help|guide|how-to|blog/i.test(page.finalUrl)
    ) {
      items.push(...extractHowToEvidence(markdown, page.finalUrl));
    }
    items.push(...extractStatisticClaims(markdown, page.finalUrl));
  }

  if (result.firecrawlStructuredFacts) {
    items.push(...fromFirecrawlFacts(result.firecrawlStructuredFacts));
  }

  // Also map top-level products/services if structuredExtraction omitted them.
  // (Caller may pass full BusinessResearchResult via pages only.)

  const unique = uniqueItems(items).slice(0, 120);
  const byType: CreativeEvidencePack["byType"] = {};
  for (const entry of unique) {
    const list = byType[entry.type] ?? [];
    list.push(entry);
    byType[entry.type] = list;
  }

  return {
    items: unique,
    byType,
    firstPartyCount: unique.filter((i) => i.sourceScope === "FIRST_PARTY")
      .length,
    safeForContentCount: unique.filter((i) => i.safeForContent).length,
  };
}

/** Customer-facing safe subset for content generation. */
export function safeCreativeEvidenceForContent(pack: CreativeEvidencePack) {
  return pack.items.filter(
    (item) =>
      item.sourceScope === "FIRST_PARTY" &&
      item.safeForContent &&
      item.confidence >= 0.45,
  );
}
