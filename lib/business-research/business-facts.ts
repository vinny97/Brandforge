/**
 * Multi-page business evidence pack.
 * Gather → score → dedupe. No marketing fluff invented here.
 */

import {
  extractMenuItemsFromMarkdown,
  extractStructuredFromPage,
} from "./structured-extraction";
import { rankOfferingCandidates, type OfferingScore } from "./score-offering-candidate";
import { extractBusinessFacts } from "./extraction";
import { meaningfulOfferingCandidates } from "./synthesis";

export type EvidenceSource = {
  id?: string;
  source_title?: string | null;
  source_url?: string | null;
  extracted_text?: string | null;
  metadata?: unknown;
};

export type BusinessEvidenceFact = {
  kind:
    | "description_snippet"
    | "offering"
    | "audience_hint"
    | "location"
    | "category_hint"
    | "page_title";
  value: string;
  sourceUrl: string | null;
  sourceTitle: string | null;
  confidence: number;
  pageType?: string;
};

export type BusinessEvidencePack = {
  businessName: string;
  facts: BusinessEvidenceFact[];
  offerings: OfferingScore[];
  /** Accepted offerings only (score gate). */
  acceptedOfferings: string[];
  location: string | null;
  categoryHint: string | null;
  aboutSnippets: string[];
  sourceUrls: string[];
  pageCount: number;
  /** Firecrawl schema JSON signals when available. */
  keyDifferentiators: string[];
  claims: string[];
  targetCustomers: string[];
  businessModel: string | null;
  extractionConfidence: number | null;
};

function pageTypeFromUrl(url: string | null | undefined) {
  if (!url) return "unknown";
  const path = url.toLowerCase();
  if (/about|our-story|team|mission/.test(path)) return "about";
  if (/menu|food|drink|caf/.test(path)) return "menu";
  if (/product|shop|collection|store/.test(path)) return "product";
  if (/service|treatment|solution|what-we-do/.test(path)) return "service";
  if (/pric|plan|package/.test(path)) return "pricing";
  if (/feature|how-it-works|platform/.test(path)) return "feature";
  if (/contact|location|find-us/.test(path)) return "contact";
  if (/blog|news|article/.test(path)) return "blog";
  return "home";
}

function metaDescription(metadata: unknown): string | null {
  if (!metadata || typeof metadata !== "object") return null;
  const description = (metadata as Record<string, unknown>).description;
  return typeof description === "string" && description.trim().length > 20
    ? description.trim()
    : null;
}

/**
 * Build an evidence pack from all scanned brand sources (multi-page).
 */
export type FirecrawlStructuredFactsInput = {
  descriptionEvidence?: string[];
  products?: Array<{ name?: string; description?: string | null }>;
  services?: Array<{ name?: string; description?: string | null }>;
  features?: string[];
  targetCustomers?: string[];
  businessModel?: string | null;
  locations?: string[];
  offers?: string[];
  keyDifferentiators?: string[];
  claims?: string[];
  sourceUrl?: string | null;
};

export function buildBusinessEvidencePack(input: {
  businessName: string;
  industry?: string | null;
  sources: EvidenceSource[];
  summaryOfferings?: Array<{ name?: unknown; type?: unknown }>;
  firecrawlStructuredFacts?: FirecrawlStructuredFactsInput | null;
  extractionConfidence?: number | null;
}): BusinessEvidencePack {
  const sources = input.sources.filter((s) =>
    String(s.extracted_text ?? "").trim(),
  );
  const facts: BusinessEvidenceFact[] = [];
  const offeringNames: Array<{ name: string; ctx: Parameters<typeof rankOfferingCandidates>[1] }> = [];

  for (const source of sources) {
    const url = source.source_url ?? null;
    const title = source.source_title ?? null;
    const markdown = String(source.extracted_text ?? "");
    const pageType = pageTypeFromUrl(url);
    const meta = metaDescription(source.metadata);

    if (title?.trim()) {
      facts.push({
        kind: "page_title",
        value: title.trim().slice(0, 200),
        sourceUrl: url,
        sourceTitle: title,
        confidence: 0.5,
        pageType,
      });
    }
    if (meta) {
      facts.push({
        kind: "description_snippet",
        value: meta.slice(0, 400),
        sourceUrl: url,
        sourceTitle: title,
        confidence: pageType === "about" ? 0.75 : 0.6,
        pageType,
      });
    }

    // About-page opening sentences make strong description evidence.
    if (pageType === "about" || pageType === "home") {
      const plain = markdown.replace(/[#>*_`\[\]]/g, " ").replace(/\s+/g, " ").trim();
      const sentence = plain.match(
        /([A-Z][^.!?]{40,220}[.!?])/,
      )?.[1];
      if (sentence && !/cookie|privacy|sign up|log in/i.test(sentence)) {
        facts.push({
          kind: "description_snippet",
          value: sentence.trim(),
          sourceUrl: url,
          sourceTitle: title,
          confidence: pageType === "about" ? 0.7 : 0.55,
          pageType,
        });
      }
    }

    // Menu / product leaf items
    const menuItems = extractMenuItemsFromMarkdown(markdown);
    for (const item of menuItems) {
      offeringNames.push({
        name: item,
        ctx: {
          nearPrice: true,
          isLeafItem: true,
          pageType,
          businessName: input.businessName,
        },
      });
    }

    const structured = extractStructuredFromPage({
      url: url ?? "https://example.com",
      pageType,
      markdown,
      title,
    });
    for (const product of structured.products) {
      offeringNames.push({
        name: product.name,
        ctx: {
          isLeafItem: true,
          pageType: pageType === "home" ? "product" : pageType,
          businessName: input.businessName,
        },
      });
    }
    for (const service of structured.services) {
      offeringNames.push({
        name: service.name,
        ctx: {
          isLeafItem: true,
          pageType: "service",
          businessName: input.businessName,
        },
      });
    }
  }

  // Legacy regex extraction across all text (backup).
  const extracted = extractBusinessFacts(
    sources.map((s) => ({ extracted_text: s.extracted_text ?? null })),
  );
  for (const product of extracted.products) {
    offeringNames.push({
      name: product,
      ctx: { pageType: "product", businessName: input.businessName },
    });
  }
  for (const service of extracted.services) {
    offeringNames.push({
      name: service,
      ctx: { pageType: "service", businessName: input.businessName },
    });
  }
  for (const row of input.summaryOfferings ?? []) {
    const name = String(row.name ?? "").trim();
    if (!name) continue;
    offeringNames.push({
      name,
      ctx: {
        pageType: row.type === "SERVICE" ? "service" : "product",
        businessName: input.businessName,
      },
    });
  }

  // Firecrawl schema JSON (homepage-first structured evidence).
  const fc = input.firecrawlStructuredFacts;
  if (fc) {
    for (const snippet of fc.descriptionEvidence ?? []) {
      if (snippet.trim().length < 20) continue;
      facts.push({
        kind: "description_snippet",
        value: snippet.trim().slice(0, 400),
        sourceUrl: fc.sourceUrl ?? null,
        sourceTitle: null,
        confidence: 0.78,
        pageType: "home",
      });
    }
    for (const product of fc.products ?? []) {
      const name = String(product.name ?? "").trim();
      if (!name) continue;
      offeringNames.push({
        name,
        ctx: {
          isLeafItem: true,
          pageType: "product",
          businessName: input.businessName,
        },
      });
    }
    for (const service of fc.services ?? []) {
      const name = String(service.name ?? "").trim();
      if (!name) continue;
      offeringNames.push({
        name,
        ctx: {
          isLeafItem: true,
          pageType: "service",
          businessName: input.businessName,
        },
      });
    }
    for (const audience of fc.targetCustomers ?? []) {
      if (audience.trim().length < 4) continue;
      facts.push({
        kind: "audience_hint",
        value: audience.trim().slice(0, 120),
        sourceUrl: fc.sourceUrl ?? null,
        sourceTitle: null,
        confidence: 0.65,
      });
    }
    for (const location of fc.locations ?? []) {
      if (location.trim().length < 2) continue;
      facts.push({
        kind: "location",
        value: location.trim().slice(0, 120),
        sourceUrl: fc.sourceUrl ?? null,
        sourceTitle: null,
        confidence: 0.7,
      });
    }
  }

  // Dedupe names then score with best context.
  const byName = new Map<string, { name: string; ctx: (typeof offeringNames)[0]["ctx"]; count: number }>();
  for (const entry of offeringNames) {
    const key = entry.name.toLowerCase();
    const existing = byName.get(key);
    if (existing) {
      existing.count += 1;
      if (entry.ctx?.nearPrice) existing.ctx = { ...existing.ctx, nearPrice: true };
      if (entry.ctx?.isLeafItem) existing.ctx = { ...existing.ctx, isLeafItem: true };
    } else {
      byName.set(key, { name: entry.name, ctx: entry.ctx ?? {}, count: 1 });
    }
  }

  const offerings = [...byName.values()]
    .map((entry) =>
      rankOfferingCandidates([entry.name], {
        ...entry.ctx,
        multiPage: entry.count > 1,
        businessName: input.businessName,
      })[0],
    )
    .filter((item): item is OfferingScore => Boolean(item))
    .sort((a, b) => b.score - a.score);

  const acceptedOfferings = meaningfulOfferingCandidates(
    offerings.filter((item) => item.accept).map((item) => item.name),
  ).slice(0, 16);

  for (const item of offerings.filter((o) => o.accept).slice(0, 16)) {
    facts.push({
      kind: "offering",
      value: item.name,
      sourceUrl: null,
      sourceTitle: null,
      confidence: item.score,
    });
  }

  if (extracted.location) {
    facts.push({
      kind: "location",
      value: extracted.location,
      sourceUrl: null,
      sourceTitle: null,
      confidence: 0.55,
    });
  }
  const categoryHint =
    input.industry?.trim() || extracted.category || null;
  if (categoryHint) {
    facts.push({
      kind: "category_hint",
      value: categoryHint,
      sourceUrl: null,
      sourceTitle: null,
      confidence: input.industry ? 0.7 : 0.45,
    });
  }

  const aboutSnippets = facts
    .filter((f) => f.kind === "description_snippet")
    .sort((a, b) => b.confidence - a.confidence)
    .map((f) => f.value)
    .slice(0, 6);

  const locationFromFacts =
    facts
      .filter((f) => f.kind === "location")
      .sort((a, b) => b.confidence - a.confidence)[0]?.value ?? null;

  return {
    businessName: input.businessName,
    facts,
    offerings,
    acceptedOfferings,
    location: locationFromFacts ?? extracted.location,
    categoryHint,
    aboutSnippets,
    sourceUrls: [
      ...new Set(
        sources.map((s) => s.source_url).filter((u): u is string => Boolean(u)),
      ),
    ],
    pageCount: sources.length,
    keyDifferentiators: (fc?.keyDifferentiators ?? []).slice(0, 10),
    claims: (fc?.claims ?? []).slice(0, 10),
    targetCustomers: (fc?.targetCustomers ?? []).slice(0, 8),
    businessModel: fc?.businessModel?.trim() || null,
    extractionConfidence:
      typeof input.extractionConfidence === "number"
        ? input.extractionConfidence
        : null,
  };
}
