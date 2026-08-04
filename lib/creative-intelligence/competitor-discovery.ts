import "server-only";

import { z } from "zod";

import { completeStructuredJson } from "@/lib/ai/structured-completion";
import { getServerEnvironment } from "@/lib/config/env";
import {
  ApifyMetaAdProvider,
} from "@/lib/creative-intelligence/meta-ad-provider";
import {
  buildMetaLibraryPageUrl,
  extractMetaPageId,
  META_COMPETITOR_COLLECTION_DEFAULTS,
} from "@/lib/creative-intelligence/meta-page";

export type CompetitorCandidate = {
  name: string;
  domain?: string;
  likelyInstagramHandle?: string;
  similarityReason: string;
  businessSimilarityScore: number;
  audienceSimilarityScore: number;
  productServiceSimilarityScore: number;
  geographicFitScore: number;
  confidenceScore: number;
};

export type MetaPageResolution = {
  facebookPageUrl?: string;
  metaPageId?: string;
  metaPageName?: string;
  metaLibraryUrl?: string;
  profileImageUrl?: string;
  resolutionMethod:
    | "WEBSITE_SOCIAL_LINK"
    | "FIRECRAWL_SOCIAL_LINK"
    | "SEARCH_PROVIDER"
    | "META_DISCOVERY"
    | "CUSTOMER_PROVIDED"
    | "ADMIN_PROVIDED";
  confidenceScore: number;
  exactPageResolved: boolean;
  verifiedAt?: string;
  warnings: string[];
};

export type CompetitorAdPreflight = {
  exactPageResolved: boolean;
  activeAdCount: number;
  historicalAdCount: number;
  usableStaticAdCount: number;
  usableCarouselAdCount: number;
  pageMatchConfidence: number;
  providerResultConfidence: number;
  status:
    | "STRONG"
    | "VALID_WITH_HISTORICAL_ADS"
    | "VALID_NO_ADS"
    | "UNRESOLVED"
    | "WRONG_PAGE"
    | "FAILED";
  checkedAt: string;
  warnings: string[];
};

export type RankedCompetitorSuggestion = CompetitorCandidate & {
  facebookPageUrl?: string;
  metaPageId?: string;
  metaLibraryUrl?: string;
  preflight?: CompetitorAdPreflight;
  suggestionScore: number;
  customerStatus: "PROPOSED" | "APPROVED" | "REJECTED";
  availabilityLabel: string;
};

const candidateSchema = z.object({
  competitors: z
    .array(
      z.object({
        name: z.string().min(2).max(120),
        domain: z.string().max(200).optional(),
        likelyInstagramHandle: z.string().max(100).optional(),
        similarityReason: z.string().min(8).max(240),
        businessSimilarityScore: z.number().min(0).max(1),
        audienceSimilarityScore: z.number().min(0).max(1),
        productServiceSimilarityScore: z.number().min(0).max(1),
        geographicFitScore: z.number().min(0).max(1),
        confidenceScore: z.number().min(0).max(1),
      }),
    )
    .min(3)
    .max(12),
});

function cleanDomain(value?: string) {
  if (!value) return undefined;
  try {
    const withProtocol = value.includes("://") ? value : `https://${value}`;
    const host = new URL(withProtocol).hostname
      .toLowerCase()
      .replace(/^www\./, "");
    if (!host || host === "localhost") return undefined;
    return host.slice(0, 200);
  } catch {
    return value
      .replace(/^https?:\/\//i, "")
      .replace(/^www\./i, "")
      .split("/")[0]
      ?.trim()
      .slice(0, 200);
  }
}

function cleanHandle(value?: string) {
  if (!value) return undefined;
  return value.replace(/^@/, "").trim().slice(0, 100) || undefined;
}

/** Generate ~8–10 internal competitor candidates from confirmed BI. */
export async function generateCompetitorCandidates(input: {
  businessName: string;
  industry?: string | null;
  businessType?: string | null;
  description?: string | null;
  websiteUrl?: string | null;
  targetAudience?: string | null;
  offerings?: string[];
  countryCode?: string | null;
  confirmedCompetitors?: string[];
}): Promise<CompetitorCandidate[]> {
  const env = getServerEnvironment();
  if (
    env.AI_MOCK_MODE === "true" ||
    (!env.OPENAI_API_KEY && !env.GEMINI_API_KEY)
  ) {
    return fallbackCandidates(input);
  }
  try {
    const completed = await completeStructuredJson({
      schema: candidateSchema,
      schemaName: "competitor_candidates",
      system:
        "Propose 8–10 real competitor businesses for Meta Ad Library research. Prefer peers of similar size and market. Never invent Meta page IDs. Never include directories, news sites, marketplaces, or parent conglomerates unless they are direct product competitors. Return structured scores between 0 and 1.",
      user: {
        businessName: input.businessName,
        industry: input.industry,
        businessType: input.businessType,
        description: input.description,
        websiteUrl: input.websiteUrl,
        targetAudience: input.targetAudience,
        offerings: input.offerings?.slice(0, 12),
        countryCode: input.countryCode ?? "GB",
        confirmedCompetitors: input.confirmedCompetitors?.slice(0, 8),
        count: 10,
      },
    });
    const own = input.businessName.trim().toLowerCase();
    const seen = new Set<string>();
    return completed.data.competitors
      .map((item) => ({
        name: item.name.trim().slice(0, 120),
        domain: cleanDomain(item.domain),
        likelyInstagramHandle: cleanHandle(item.likelyInstagramHandle),
        similarityReason: item.similarityReason.trim().slice(0, 240),
        businessSimilarityScore: clamp01(item.businessSimilarityScore),
        audienceSimilarityScore: clamp01(item.audienceSimilarityScore),
        productServiceSimilarityScore: clamp01(
          item.productServiceSimilarityScore,
        ),
        geographicFitScore: clamp01(item.geographicFitScore),
        confidenceScore: clamp01(item.confidenceScore),
      }))
      .filter((item) => {
        const key = item.name.toLowerCase();
        if (!item.name || key === own || seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, 10);
  } catch {
    return fallbackCandidates(input);
  }
}

function fallbackCandidates(input: {
  businessName: string;
  industry?: string | null;
  businessType?: string | null;
  targetAudience?: string | null;
  countryCode?: string | null;
}): CompetitorCandidate[] {
  const industry = (input.industry ?? input.businessType ?? "local business")
    .trim()
    .toLowerCase();
  const audience = (input.targetAudience ?? "nearby customers").trim();
  const market =
    input.countryCode?.toUpperCase() === "US" ? "regional" : "local";
  return [1, 2, 3, 4, 5, 6, 7, 8].map((index) => ({
    name: `${industry} peer ${index}`
      .replace(/\b\w/g, (letter) => letter.toUpperCase())
      .slice(0, 120),
    similarityReason: `Similar ${industry} focus for ${audience} in a ${market} market.`,
    businessSimilarityScore: 0.45,
    audienceSimilarityScore: 0.4,
    productServiceSimilarityScore: 0.4,
    geographicFitScore: 0.35,
    confidenceScore: 0.3,
  }));
}

function clamp01(value: number) {
  return Math.max(0, Math.min(1, value));
}

/** Extract Facebook page links from a competitor website homepage. */
export async function resolveFacebookPageFromWebsite(domain?: string): Promise<{
  facebookPageUrl?: string;
  method: MetaPageResolution["resolutionMethod"];
  confidenceScore: number;
  warnings: string[];
}> {
  const host = cleanDomain(domain);
  if (!host)
    return {
      method: "WEBSITE_SOCIAL_LINK",
      confidenceScore: 0,
      warnings: ["No domain available."],
    };
  try {
    const response = await fetch(`https://${host}`, {
      redirect: "follow",
      signal: AbortSignal.timeout(12_000),
      headers: {
        "user-agent":
          "BrandForgeBot/1.0 (+https://brand-forge.co.uk; competitor-verification)",
        accept: "text/html",
      },
    });
    if (!response.ok)
      return {
        method: "WEBSITE_SOCIAL_LINK",
        confidenceScore: 0,
        warnings: [`Website returned HTTP ${response.status}.`],
      };
    const html = (await response.text()).slice(0, 500_000);
    const matches = [
      ...html.matchAll(
        /https?:\/\/(?:www\.)?(?:facebook|fb)\.com\/[A-Za-z0-9._\-/]+/gi,
      ),
    ].map((match) => match[0].replace(/["'>\s].*$/, ""));
    const pageUrl = matches.find(
      (url) =>
        !/\/(sharer|share|dialog|plugins|login|watch|reel|groups|events)\b/i.test(
          url,
        ),
    );
    if (!pageUrl)
      return {
        method: "WEBSITE_SOCIAL_LINK",
        confidenceScore: 0.2,
        warnings: ["No Facebook page link found on the website."],
      };
    return {
      facebookPageUrl: pageUrl,
      method: "WEBSITE_SOCIAL_LINK",
      confidenceScore: 0.75,
      warnings: [],
    };
  } catch (error) {
    return {
      method: "WEBSITE_SOCIAL_LINK",
      confidenceScore: 0,
      warnings: [
        error instanceof Error
          ? error.message.slice(0, 160)
          : "Website fetch failed.",
      ],
    };
  }
}

/**
 * Resolve a Meta page ID from customer-provided URL, website social links, or
 * explicit page ID. Keyword discovery is intentionally not automatic here.
 */
export async function resolveMetaPageForCompetitor(input: {
  name: string;
  domain?: string;
  metaPageId?: string;
  metaLibraryUrl?: string;
  facebookPageUrl?: string;
}): Promise<MetaPageResolution> {
  const warnings: string[] = [];
  const fromCustomer = extractMetaPageId({
    pageId: input.metaPageId,
    libraryUrl: input.metaLibraryUrl ?? input.facebookPageUrl,
    pageUrl: input.facebookPageUrl ?? input.metaLibraryUrl,
  });
  if (fromCustomer) {
    return {
      metaPageId: fromCustomer,
      facebookPageUrl: input.facebookPageUrl,
      metaLibraryUrl: buildMetaLibraryPageUrl({
        pageId: fromCustomer,
        activeStatus: "active",
        countryCode: META_COMPETITOR_COLLECTION_DEFAULTS.countryCode,
      }),
      metaPageName: input.name,
      resolutionMethod: "CUSTOMER_PROVIDED",
      confidenceScore: 0.95,
      exactPageResolved: true,
      verifiedAt: new Date().toISOString(),
      warnings,
    };
  }

  const website = await resolveFacebookPageFromWebsite(input.domain);
  warnings.push(...website.warnings);
  if (website.facebookPageUrl) {
    const pageId = extractMetaPageId({
      pageUrl: website.facebookPageUrl,
      libraryUrl: website.facebookPageUrl,
    });
    if (pageId) {
      return {
        facebookPageUrl: website.facebookPageUrl,
        metaPageId: pageId,
        metaLibraryUrl: buildMetaLibraryPageUrl({
          pageId,
          activeStatus: "active",
          countryCode: META_COMPETITOR_COLLECTION_DEFAULTS.countryCode,
        }),
        metaPageName: input.name,
        resolutionMethod: website.method,
        confidenceScore: website.confidenceScore,
        exactPageResolved: true,
        verifiedAt: new Date().toISOString(),
        warnings,
      };
    }
    warnings.push(
      "Found a Facebook link on the website but could not extract a numeric page ID.",
    );
    return {
      facebookPageUrl: website.facebookPageUrl,
      resolutionMethod: website.method,
      confidenceScore: website.confidenceScore * 0.5,
      exactPageResolved: false,
      warnings,
    };
  }

  return {
    resolutionMethod: "META_DISCOVERY",
    confidenceScore: 0,
    exactPageResolved: false,
    warnings: [
      ...warnings,
      "Could not resolve an exact Meta page ID. Ask the customer for an Ads Library page URL.",
    ],
  };
}

/**
 * Cheap preflight against an exact Meta page. Does not run full analysis.
 * Uses active ads first; historical only when active returns nothing.
 */
export async function preflightCompetitorAds(input: {
  metaPageId?: string;
  metaPageName?: string;
}): Promise<CompetitorAdPreflight> {
  const checkedAt = new Date().toISOString();
  if (!input.metaPageId || !/^\d{5,30}$/.test(input.metaPageId)) {
    return {
      exactPageResolved: false,
      activeAdCount: 0,
      historicalAdCount: 0,
      usableStaticAdCount: 0,
      usableCarouselAdCount: 0,
      pageMatchConfidence: 0,
      providerResultConfidence: 0,
      status: "UNRESOLVED",
      checkedAt,
      warnings: ["Exact Meta page ID is required for preflight."],
    };
  }

  try {
    // Lazy-load normaliser to avoid a circular import with service.ts.
    const { normalizeMetaAd } = await import(
      "@/lib/creative-intelligence/service"
    );
    const provider = new ApifyMetaAdProvider();
    const active = await provider.collectAds({
      pageId: input.metaPageId,
      country: META_COMPETITOR_COLLECTION_DEFAULTS.countryCode,
      activeStatus: "ACTIVE",
      maxResults: 10,
      requireExactPage: true,
    });
    const activeNormalized = active.records
      .map((item) => normalizeMetaAd(item))
      .filter((item): item is NonNullable<typeof item> => Boolean(item));
    const usableActive = activeNormalized.filter(
      (ad) =>
        (ad.mediaType === "IMAGE" || ad.mediaType === "CAROUSEL") &&
        ad.mediaUrls.length > 0,
    );

    let historicalCount = 0;
    let usableHistorical = usableActive;
    if (usableActive.length === 0) {
      const historical = await provider.collectAds({
        pageId: input.metaPageId,
        country: META_COMPETITOR_COLLECTION_DEFAULTS.countryCode,
        activeStatus: "ALL",
        maxResults: 10,
        requireExactPage: true,
      });
      const historicalNormalized = historical.records
        .map((item) => normalizeMetaAd(item))
        .filter((item): item is NonNullable<typeof item> => Boolean(item));
      historicalCount = historicalNormalized.length;
      usableHistorical = historicalNormalized.filter(
        (ad) =>
          (ad.mediaType === "IMAGE" || ad.mediaType === "CAROUSEL") &&
          ad.mediaUrls.length > 0,
      );
    }

    const usable = usableActive.length > 0 ? usableActive : usableHistorical;
    const staticCount = usable.filter((ad) => ad.mediaType === "IMAGE").length;
    const carouselCount = usable.filter(
      (ad) => ad.mediaType === "CAROUSEL",
    ).length;

    let status: CompetitorAdPreflight["status"] = "VALID_NO_ADS";
    if (usableActive.length > 0) status = "STRONG";
    else if (usable.length > 0) status = "VALID_WITH_HISTORICAL_ADS";

    return {
      exactPageResolved: true,
      activeAdCount: activeNormalized.length,
      historicalAdCount: historicalCount,
      usableStaticAdCount: staticCount,
      usableCarouselAdCount: carouselCount,
      pageMatchConfidence: 0.85,
      providerResultConfidence: usable.length > 0 ? 0.8 : 0.55,
      status,
      checkedAt,
      warnings:
        usable.length === 0
          ? ["No usable image or carousel ads found on this page yet."]
          : [],
    };
  } catch (error) {
    return {
      exactPageResolved: true,
      activeAdCount: 0,
      historicalAdCount: 0,
      usableStaticAdCount: 0,
      usableCarouselAdCount: 0,
      pageMatchConfidence: 0.4,
      providerResultConfidence: 0,
      status: "FAILED",
      checkedAt,
      warnings: [
        error instanceof Error
          ? error.message.slice(0, 200)
          : "Preflight collection failed.",
      ],
    };
  }
}

export function rankCompetitorSuggestions(
  candidates: Array<
    CompetitorCandidate & {
      metaPageId?: string;
      metaLibraryUrl?: string;
      facebookPageUrl?: string;
      preflight?: CompetitorAdPreflight;
    }
  >,
): RankedCompetitorSuggestion[] {
  return candidates
    .map((candidate) => {
      const exactPageConfidence = candidate.metaPageId
        ? (candidate.preflight?.pageMatchConfidence ?? 0.7)
        : 0;
      const usableAds =
        (candidate.preflight?.usableStaticAdCount ?? 0) +
        (candidate.preflight?.usableCarouselAdCount ?? 0);
      const usableAdAvailabilityScore =
        candidate.preflight?.status === "STRONG"
          ? 1
          : candidate.preflight?.status === "VALID_WITH_HISTORICAL_ADS"
            ? 0.7
            : candidate.preflight?.status === "VALID_NO_ADS"
              ? 0.25
              : usableAds > 0
                ? 0.5
                : 0;
      const suggestionScore =
        candidate.businessSimilarityScore * 0.3 +
        candidate.audienceSimilarityScore * 0.2 +
        candidate.productServiceSimilarityScore * 0.15 +
        exactPageConfidence * 0.15 +
        usableAdAvailabilityScore * 0.15 +
        candidate.geographicFitScore * 0.05;

      let availabilityLabel = "Meta page not resolved yet";
      if (candidate.preflight?.status === "STRONG")
        availabilityLabel = `${candidate.preflight.activeAdCount || usableAds} current ads found`;
      else if (candidate.preflight?.status === "VALID_WITH_HISTORICAL_ADS")
        availabilityLabel = "Historical creative available";
      else if (candidate.preflight?.status === "VALID_NO_ADS")
        availabilityLabel = "No current Meta ads found";
      else if (candidate.metaPageId)
        availabilityLabel = "Page resolved — ads not checked yet";

      return {
        ...candidate,
        suggestionScore,
        customerStatus: "PROPOSED" as const,
        availabilityLabel,
      };
    })
    .sort((left, right) => right.suggestionScore - left.suggestionScore);
}

/**
 * Full discovery path for onboarding: generate candidates, resolve pages when
 * cheap signals exist, optionally preflight (costly — only top few when enabled).
 */
export async function discoverRankedCompetitors(input: {
  businessName: string;
  industry?: string | null;
  businessType?: string | null;
  description?: string | null;
  websiteUrl?: string | null;
  targetAudience?: string | null;
  offerings?: string[];
  countryCode?: string | null;
  /** When true, run Apify preflight for top resolved candidates (costs money). */
  runPreflight?: boolean;
  limit?: number;
}): Promise<RankedCompetitorSuggestion[]> {
  const candidates = await generateCompetitorCandidates(input);
  const resolved = await Promise.all(
    candidates.map(async (candidate) => {
      const page = await resolveMetaPageForCompetitor({
        name: candidate.name,
        domain: candidate.domain,
      });
      return {
        ...candidate,
        metaPageId: page.metaPageId,
        metaLibraryUrl: page.metaLibraryUrl,
        facebookPageUrl: page.facebookPageUrl,
      };
    }),
  );

  let withPreflight = resolved;
  if (input.runPreflight) {
    const top = [...resolved]
      .sort(
        (a, b) =>
          (b.metaPageId ? 1 : 0) - (a.metaPageId ? 1 : 0) ||
          b.confidenceScore - a.confidenceScore,
      )
      .slice(0, 5);
    const preflighted = await Promise.all(
      top.map(async (candidate) => {
        if (!candidate.metaPageId) return candidate;
        const preflight = await preflightCompetitorAds({
          metaPageId: candidate.metaPageId,
          metaPageName: candidate.name,
        });
        return { ...candidate, preflight };
      }),
    );
    const byName = new Map(preflighted.map((item) => [item.name, item]));
    withPreflight = resolved.map(
      (candidate) => byName.get(candidate.name) ?? candidate,
    );
  }

  return rankCompetitorSuggestions(withPreflight).slice(0, input.limit ?? 3);
}
