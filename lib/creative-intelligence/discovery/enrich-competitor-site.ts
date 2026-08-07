/**
 * Competitor website enrichment (EXTERNAL source scope).
 *
 * After a competitor is shortlisted, scrape a few high-value pages
 * (not a full deep crawl) for positioning, offerings, pricing signals,
 * offers, and CTAs. Never treat this as first-party customer truth.
 */

import { getFirecrawlCompetitorApiKey } from "@/lib/config/features";
import { normalizeDomain } from "./blocklist";
import type { ScrapedCompetitorProfile } from "./types";

const API_BASE = "https://api.firecrawl.dev/v2";

export type CompetitorSiteEnrichment = {
  sourceScope: "EXTERNAL";
  pagesScraped: string[];
  products: string[];
  services: string[];
  pricingSignals: string[];
  offers: string[];
  ctaHooks: string[];
  contentThemes: string[];
  customerSegments: string[];
  socialLinks: string[];
  positioning: string | null;
  confidence: number;
};

const HIGH_VALUE_PATH =
  /\/(?:pricing|plans?|products?|shop|collections?|services?|features?|solutions?|menu|offers?|about)(?:\/|$)/i;

const SKIP_PATH =
  /\/(?:privacy|terms|login|cart|checkout|cookie|account|blog|news|tag|author)/i;

function clean(value: string, max = 160) {
  return value.replace(/\s+/g, " ").trim().slice(0, max);
}

function unique(values: string[], max = 20) {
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

function absoluteUrl(value: unknown, base: string) {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value, base);
    url.hash = "";
    return url.toString();
  } catch {
    return null;
  }
}

function collectLinks(value: unknown, base: string): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      if (typeof item === "string") return absoluteUrl(item, base);
      if (item && typeof item === "object" && "url" in item) {
        return absoluteUrl((item as { url?: unknown }).url, base);
      }
      return null;
    })
    .filter((item): item is string => Boolean(item));
}

function sameDomain(url: string, homepage: string) {
  const a = normalizeDomain(url);
  const b = normalizeDomain(homepage);
  return Boolean(a && b && a === b);
}

/**
 * Pick up to `limit` same-domain high-value pages from homepage links.
 */
export function selectCompetitorEnrichmentPages(input: {
  homepageUrl: string;
  links: string[];
  limit?: number;
}): string[] {
  const limit = input.limit ?? 2;
  const scored = input.links
    .filter((url) => sameDomain(url, input.homepageUrl))
    .filter((url) => !SKIP_PATH.test(url))
    .map((url) => {
      let score = 0;
      if (HIGH_VALUE_PATH.test(url)) score += 100;
      if (/\/pricing|\/plans?/i.test(url)) score += 20;
      if (/\/products?|\/shop|\/menu/i.test(url)) score += 15;
      if (/\/services?|\/features?/i.test(url)) score += 15;
      if (/\/about/i.test(url)) score += 5;
      try {
        const path = new URL(url).pathname;
        if (path === "/" || path === "") score = 0;
      } catch {
        score = 0;
      }
      return { url, score };
    })
    .filter((item) => item.score >= 100)
    .sort((a, b) => b.score - a.score);

  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of scored) {
    const key = item.url.replace(/\/$/, "").toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item.url);
    if (out.length >= limit) break;
  }
  return out;
}

/** Deterministic extraction from competitor page markdown (EXTERNAL). */
export function extractCompetitorPageSignals(input: {
  url: string;
  markdown?: string | null;
  title?: string | null;
}): Omit<CompetitorSiteEnrichment, "sourceScope" | "pagesScraped" | "confidence" | "socialLinks" | "positioning"> {
  const markdown = input.markdown ?? "";
  const text = markdown
    .replace(/!\[[^\]]*]\([^)]+\)/g, " ")
    .replace(/\[[^\]]*]\([^)]+\)/g, "$1")
    .replace(/[#>*_`]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const products: string[] = [];
  const services: string[] = [];
  const pricingSignals: string[] = [];
  const offers: string[] = [];
  const ctaHooks: string[] = [];
  const contentThemes: string[] = [];
  const customerSegments: string[] = [];

  for (const match of markdown.matchAll(/^#{1,3}\s+(.{3,60})$/gm)) {
    const heading = clean(match[1] ?? "", 60);
    if (!heading) continue;
    if (/home|about|contact|blog|login|cart|privacy|menu|nav/i.test(heading))
      continue;
    if (/\/products?|\/shop|\/menu|\/collections?/i.test(input.url)) {
      products.push(heading);
    } else if (/\/services?|\/treatments?|\/solutions?/i.test(input.url)) {
      services.push(heading);
    } else if (/feature|capability|integration/i.test(heading)) {
      contentThemes.push(heading);
    } else {
      contentThemes.push(heading);
    }
  }

  for (const match of text.matchAll(
    /(?:£|\$|€)\s?\d+(?:[.,]\d{2})?(?:\s*\/\s*(?:mo|month|yr|year))?/g,
  )) {
    pricingSignals.push(clean(match[0] ?? "", 40));
  }

  for (const match of text.matchAll(
    /\b(?:\d+%\s+off|free trial|free consultation|limited[- ]time|sale|discount|buy one get|introductory offer)[^.!?]{0,60}/gi,
  )) {
    offers.push(clean(match[0] ?? "", 120));
  }

  for (const match of text.matchAll(
    /\b(?:shop now|book now|get started|start free|try free|learn more|sign up|order now|claim offer|schedule|contact us)\b/gi,
  )) {
    ctaHooks.push(clean(match[0] ?? "", 40));
  }

  for (const match of text.matchAll(
    /\b(?:for|built for|designed for|ideal for)\s+([A-Za-z][A-Za-z0-9 ,&'/-]{4,60})/gi,
  )) {
    customerSegments.push(clean(match[1] ?? "", 80));
  }

  if (/\/pricing|\/plans?/i.test(input.url)) {
    for (const match of markdown.matchAll(
      /\b(Free|Starter|Basic|Pro|Professional|Business|Enterprise|Growth)\b/gi,
    )) {
      pricingSignals.push(clean(match[0] ?? "", 40));
    }
  }

  return {
    products: unique(products, 16),
    services: unique(services, 16),
    pricingSignals: unique(pricingSignals, 12),
    offers: unique(offers, 10),
    ctaHooks: unique(ctaHooks, 10),
    contentThemes: unique(contentThemes, 16),
    customerSegments: unique(customerSegments, 8),
  };
}

async function scrapeMarkdownPage(input: {
  url: string;
  apiKey: string;
  fetcher: typeof fetch;
}): Promise<{
  finalUrl: string;
  markdown: string;
  title: string | null;
  links: string[];
} | null> {
  try {
    const response = await input.fetcher(`${API_BASE}/scrape`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${input.apiKey}`,
        "Content-Type": "application/json",
      },
      signal: AbortSignal.timeout(35_000),
      body: JSON.stringify({
        url: input.url,
        formats: ["markdown", "links"],
        onlyMainContent: true,
        blockAds: true,
        removeBase64Images: true,
        timeout: 30_000,
      }),
    });
    const payload = (await response.json()) as {
      success?: boolean;
      data?: {
        metadata?: Record<string, unknown>;
        markdown?: string;
        links?: unknown;
      };
    };
    if (!response.ok || !payload.data) return null;
    const meta = payload.data.metadata ?? {};
    const finalUrl =
      absoluteUrl(meta.sourceURL ?? meta.sourceUrl ?? meta.url, input.url) ??
      input.url;
    return {
      finalUrl,
      markdown:
        typeof payload.data.markdown === "string"
          ? payload.data.markdown.slice(0, 20_000)
          : "",
      title: typeof meta.title === "string" ? meta.title : null,
      links: collectLinks(payload.data.links, finalUrl),
    };
  } catch {
    return null;
  }
}

/**
 * Enrich a shortlisted competitor beyond homepage-only scrape.
 * Cost-controlled: homepage links + up to 2 high-value pages.
 */
export async function enrichCompetitorSite(input: {
  homepage: ScrapedCompetitorProfile;
  /** Optional homepage markdown/links if already scraped. */
  homepageMarkdown?: string | null;
  homepageLinks?: string[];
  apiKey?: string;
  fetcher?: typeof fetch;
  maxPages?: number;
}): Promise<CompetitorSiteEnrichment> {
  const apiKey = input.apiKey ?? getFirecrawlCompetitorApiKey();
  const fetcher = input.fetcher ?? fetch;
  const empty: CompetitorSiteEnrichment = {
    sourceScope: "EXTERNAL",
    pagesScraped: [input.homepage.websiteUrl],
    products: [],
    services: [],
    pricingSignals: [],
    offers: [],
    ctaHooks: [],
    contentThemes: [],
    customerSegments: [],
    socialLinks: [
      input.homepage.facebookUrl,
      input.homepage.instagramUrl,
    ].filter((item): item is string => Boolean(item)),
    positioning: input.homepage.positioning ?? null,
    confidence: 0.35,
  };

  if (!apiKey?.trim()) return empty;

  // Prefer links already known; otherwise scrape homepage once for links.
  let links = input.homepageLinks ?? [];
  let homepageMarkdown = input.homepageMarkdown ?? null;
  if (!links.length || !homepageMarkdown) {
    const home = await scrapeMarkdownPage({
      url: input.homepage.websiteUrl,
      apiKey,
      fetcher,
    });
    if (home) {
      links = home.links;
      homepageMarkdown = home.markdown;
    }
  }

  const homeSignals = extractCompetitorPageSignals({
    url: input.homepage.websiteUrl,
    markdown: homepageMarkdown,
    title: input.homepage.name,
  });

  const targets = selectCompetitorEnrichmentPages({
    homepageUrl: input.homepage.websiteUrl,
    links,
    limit: input.maxPages ?? 2,
  });

  const pagesScraped = [input.homepage.websiteUrl];
  const merged = { ...homeSignals };

  for (const target of targets) {
    const page = await scrapeMarkdownPage({
      url: target,
      apiKey,
      fetcher,
    });
    if (!page) continue;
    pagesScraped.push(page.finalUrl);
    const signals = extractCompetitorPageSignals({
      url: page.finalUrl,
      markdown: page.markdown,
      title: page.title,
    });
    merged.products.push(...signals.products);
    merged.services.push(...signals.services);
    merged.pricingSignals.push(...signals.pricingSignals);
    merged.offers.push(...signals.offers);
    merged.ctaHooks.push(...signals.ctaHooks);
    merged.contentThemes.push(...signals.contentThemes);
    merged.customerSegments.push(...signals.customerSegments);
  }

  // Include homepage offerings as product/service hints.
  for (const offering of input.homepage.offerings ?? []) {
    if (/service|treatment|consult/i.test(offering)) {
      merged.services.push(offering);
    } else {
      merged.products.push(offering);
    }
  }

  const entityCount =
    merged.products.length +
    merged.services.length +
    merged.pricingSignals.length +
    merged.offers.length;

  return {
    sourceScope: "EXTERNAL",
    pagesScraped: [...new Set(pagesScraped)].slice(0, 6),
    products: unique(merged.products, 20),
    services: unique(merged.services, 20),
    pricingSignals: unique(merged.pricingSignals, 12),
    offers: unique(merged.offers, 10),
    ctaHooks: unique(merged.ctaHooks, 10),
    contentThemes: unique(merged.contentThemes, 16),
    customerSegments: unique(merged.customerSegments, 8),
    socialLinks: empty.socialLinks,
    positioning:
      input.homepage.positioning ||
      input.homepage.shortDescription ||
      null,
    confidence: Math.min(0.9, 0.4 + entityCount * 0.04 + pagesScraped.length * 0.05),
  };
}

/** Merge enrichment into a scraped profile for pipeline consumers. */
export function applyEnrichmentToProfile(
  profile: ScrapedCompetitorProfile,
  enrichment: CompetitorSiteEnrichment,
): ScrapedCompetitorProfile {
  const offerings = unique(
    [
      ...(profile.offerings ?? []),
      ...enrichment.products,
      ...enrichment.services,
    ],
    16,
  );
  return {
    ...profile,
    offerings: offerings.length ? offerings : profile.offerings,
    positioning: enrichment.positioning || profile.positioning,
    shortDescription:
      profile.shortDescription ||
      enrichment.positioning ||
      (offerings[0] ? `Offers ${offerings.slice(0, 3).join(", ")}` : null),
  };
}
