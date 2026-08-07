import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { searchFirecrawlWeb } from "@/lib/business-research/providers/firecrawl-search";
import {
  generateCompetitorCandidates,
  preflightCompetitorAds,
  resolveMetaPageForCompetitor,
} from "@/lib/creative-intelligence/competitor-discovery";
import {
  getCompetitorDiscoveryLimit,
  getCompetitorShortlistLimit,
  getFirecrawlCompetitorApiKey,
  isCompetitorAiFallbackEnabled,
  isFirecrawlCompetitorDiscoveryEnabled,
} from "@/lib/config/features";
import { getServerEnvironment } from "@/lib/config/env";
import { normalizeDomain } from "./blocklist";
import { filterSearchResults } from "./filter";
import { buildCompetitorSearchQueries } from "./query-builder";
import { rankCompetitorCandidates } from "./ranker";
import {
  applyEnrichmentToProfile,
  enrichCompetitorSite,
} from "./enrich-competitor-site";
import { scrapeCompetitorHomepage } from "./scrape-competitor";
import type {
  CompetitorDiscoveryBrandInput,
  DiscoveredCompetitor,
  FirecrawlSearchHit,
} from "./types";

export type CompetitorDiscoveryResult = {
  direct: DiscoveredCompetitor[];
  creativeIntelligence: DiscoveredCompetitor[];
  all: DiscoveredCompetitor[];
  scope: string;
  discoveryRunId?: string;
};

function cleanHandle(value?: string | null) {
  if (!value) return undefined;
  const match = value.match(/instagram\.com\/([^/?#]+)/i);
  const handle = (match?.[1] ?? value).replace(/^@/, "").trim();
  return handle || undefined;
}

/**
 * Firecrawl search → filter → AI rank → scrape shortlist →
 * site enrichment (EXTERNAL) → Meta enrich → save.
 *
 * Competitor ads are creative intelligence / pattern discovery —
 * never literal ad copying.
 */
export async function runFirecrawlCompetitorDiscovery(input: {
  brand: CompetitorDiscoveryBrandInput;
  database?: SupabaseClient;
  runPreflight?: boolean;
  /** When false, skip multi-page site enrichment (faster/cheaper). Default true. */
  enrichSites?: boolean;
}): Promise<CompetitorDiscoveryResult> {
  const env = getServerEnvironment();
  const limit = getCompetitorDiscoveryLimit();
  const shortlistLimit = getCompetitorShortlistLimit();
  const built = buildCompetitorSearchQueries(input.brand);
  const ownDomain = normalizeDomain(input.brand.websiteUrl);
  const filterReasons: Record<string, number> = {};
  let resultsReturned = 0;
  let credits = 0;
  const allHits: FirecrawlSearchHit[] = [];
  const queriesUsed: string[] = [];
  let filtered = filterSearchResults({
    hits: [],
    ownDomain,
    ownName: input.brand.businessName,
  });

  // Progressive search: keep broadening queries until we have enough kept hits.
  // Do not stop on raw hit count alone — directories often fill the first page.
  for (const query of built.queries) {
    if (filtered.kept.length >= limit) break;
    queriesUsed.push(query);
    try {
      // Drop geo targeting on broader queries (no city / product-only tails).
      const useGeo =
        Boolean(built.location) &&
        !/alternatives|SaaS tools|online stores|ecommerce brands/i.test(query) &&
        (query.includes(built.location!) ||
          (input.brand.region
            ? query.includes(input.brand.region.trim())
            : false));
      const search = await searchFirecrawlWeb({
        query,
        limit,
        location: useGeo ? built.location : undefined,
        country: built.country,
      });
      credits += search.creditsUsed ?? 0;
      resultsReturned += search.results.length;
      for (const hit of search.results) {
        if (!allHits.some((existing) => existing.url === hit.url)) {
          allHits.push({
            ...hit,
            position: allHits.length + 1,
          });
        }
      }
      filtered = filterSearchResults({
        hits: allHits,
        ownDomain,
        ownName: input.brand.businessName,
      });
    } catch (error) {
      console.warn("Firecrawl competitor search failed", {
        query,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  for (const [key, value] of Object.entries(filtered.filterReasons)) {
    filterReasons[key] = (filterReasons[key] ?? 0) + value;
  }

  let ranked = filtered.kept.length
    ? await rankCompetitorCandidates({
        brand: input.brand,
        candidates: filtered.kept.slice(0, limit),
      }).catch((error) => {
        console.warn("Competitor AI ranking failed", {
          message: error instanceof Error ? error.message : String(error),
        });
        // Fallback: treat filtered search hits as weak candidates without inventing.
        return filtered.kept.slice(0, shortlistLimit).map((hit) => ({
          ...hit,
          is_competitor: true as const,
          competitor_type: "INDIRECT" as const,
          relevance_score: 0.5,
          reason: "Passed search filters; AI ranking unavailable.",
          same_location: Boolean(built.location),
          same_customer: true,
          same_product_or_service: true,
          confidence: 0.4,
        }));
      })
    : [];

  // AI fallback only when Firecrawl path produced nothing.
  let usedAiFallback = false;
  if (
    !ranked.length &&
    isCompetitorAiFallbackEnabled() &&
    (env.OPENROUTER_API_KEY || env.OPENAI_API_KEY || env.GEMINI_API_KEY)
  ) {
    usedAiFallback = true;
    const llm = await generateCompetitorCandidates(input.brand);
    ranked = llm
      .filter((item) => item.domain || item.name)
      .slice(0, shortlistLimit)
      .map((item, index) => ({
        title: item.name,
        description: item.similarityReason,
        url: item.domain ? `https://${item.domain}` : "",
        position: index + 1,
        domain: item.domain ?? null,
        is_competitor: true,
        competitor_type: "INDIRECT" as const,
        relevance_score: item.confidenceScore,
        reason: `${item.similarityReason} (AI fallback — verify)`,
        same_location: item.geographicFitScore >= 0.5,
        same_customer: item.audienceSimilarityScore >= 0.5,
        same_product_or_service: item.productServiceSimilarityScore >= 0.5,
        confidence: item.confidenceScore * 0.7,
      }));
  }

  const shortlist = ranked.slice(0, shortlistLimit);
  const discovered: DiscoveredCompetitor[] = [];

  for (const candidate of shortlist) {
    const isAiFallback =
      usedAiFallback || candidate.reason.includes("AI fallback");
    const discoverySource = isAiFallback ? "AI_FALLBACK" : "FIRECRAWL";

    let scraped = candidate.url.startsWith("http")
      ? await scrapeCompetitorHomepage({
          url: candidate.url,
          fallbackName: candidate.title,
        })
      : null;

    // EXTERNAL site enrichment: a few high-value pages (not a full crawl).
    let siteEnrichment: DiscoveredCompetitor["siteEnrichment"];
    if (scraped && input.enrichSites !== false) {
      try {
        const enrichment = await enrichCompetitorSite({
          homepage: scraped,
          maxPages: 2,
        });
        scraped = applyEnrichmentToProfile(scraped, enrichment);
        siteEnrichment = {
          sourceScope: "EXTERNAL",
          pagesScraped: enrichment.pagesScraped,
          products: enrichment.products,
          services: enrichment.services,
          pricingSignals: enrichment.pricingSignals,
          offers: enrichment.offers,
          ctaHooks: enrichment.ctaHooks,
          contentThemes: enrichment.contentThemes,
          customerSegments: enrichment.customerSegments,
          confidence: enrichment.confidence,
        };
      } catch {
        // Homepage-only profile remains usable.
      }
    }

    // Resolve Meta page when scrape didn't get an ID.
    let metaPageId = scraped?.metaPageId ?? undefined;
    let metaLibraryUrl = scraped?.metaLibraryUrl ?? undefined;
    let facebookUrl = scraped?.facebookUrl ?? undefined;
    if (!metaPageId && (scraped?.domain || candidate.domain)) {
      const page = await resolveMetaPageForCompetitor({
        name: scraped?.name || candidate.title,
        domain: scraped?.domain || candidate.domain || undefined,
        facebookPageUrl: facebookUrl || undefined,
      });
      metaPageId = page.metaPageId;
      metaLibraryUrl = page.metaLibraryUrl;
      facebookUrl = page.facebookPageUrl || facebookUrl;
    }

    let metaAdsAvailable = false;
    let preflightStatus: string | undefined;
    const canPreflight =
      Boolean(input.runPreflight) &&
      Boolean(env.APIFY_TOKEN?.trim()) &&
      Boolean(metaPageId);
    if (canPreflight && metaPageId) {
      const preflight = await preflightCompetitorAds({
        metaPageId,
        metaPageName: scraped?.name || candidate.title,
      });
      preflightStatus = preflight.status;
      metaAdsAvailable =
        preflight.status === "STRONG" ||
        preflight.status === "VALID_WITH_HISTORICAL_ADS" ||
        preflight.usableStaticAdCount + preflight.usableCarouselAdCount > 0;
    }

    const name = (scraped?.name || candidate.title || candidate.domain || "Competitor")
      .replace(/\s*[|–—-].*$/, "")
      .trim()
      .slice(0, 120);
    if (name.length < 2) continue;

    discovered.push({
      name,
      domain: scraped?.domain || candidate.domain || undefined,
      websiteUrl: scraped?.websiteUrl || candidate.url,
      locationText: scraped?.locationText,
      shortDescription: scraped?.shortDescription || candidate.description,
      positioning: scraped?.positioning,
      offerings: scraped?.offerings,
      facebookUrl,
      instagramUrl: scraped?.instagramUrl,
      metaPageId,
      metaLibraryUrl,
      discoveryQuery: queriesUsed[0],
      discoverySource,
      firecrawlResultPosition: candidate.position,
      competitorType: candidate.competitor_type,
      relevanceScore: candidate.relevance_score,
      aiReason: candidate.reason,
      confidence: candidate.confidence,
      sameLocation: candidate.same_location,
      sameCustomer: candidate.same_customer,
      sameProductOrService: candidate.same_product_or_service,
      metaAdsAvailable,
      // Exact page is enough for CI eligibility; ads are a bonus signal.
      creativeIntelligenceEligible: Boolean(metaPageId),
      isCompetitor: true,
      preflightStatus,
      rawSearchTitle: candidate.title,
      rawSearchDescription: candidate.description,
      rawSearchUrl: candidate.url,
      siteEnrichment,
    });
  }

  // Never wipe list just because Meta ads are empty.
  discovered.sort((a, b) => b.relevanceScore - a.relevanceScore);

  let discoveryRunId: string | undefined;
  if (input.database && input.brand.workspaceId && input.brand.brandId) {
    discoveryRunId = await persistDiscoveryResults({
      database: input.database,
      workspaceId: input.brand.workspaceId,
      brandId: input.brand.brandId,
      scope: built.scope,
      queries: queriesUsed,
      resultsReturned,
      resultsFiltered: allHits.length - filtered.kept.length,
      filterReasons,
      rankedCount: ranked.length,
      saved: discovered,
      firecrawlCredits: credits || null,
    });
  }

  const creativeIntelligence = discovered.filter(
    (item) => item.creativeIntelligenceEligible,
  );
  const direct = discovered.filter((item) => item.isCompetitor);

  console.info("competitor_discovery_completed", {
    scope: built.scope,
    queries: queriesUsed,
    resultsReturned,
    keptAfterFilter: filtered.kept.length,
    ranked: ranked.length,
    saved: discovered.length,
    ciEligible: creativeIntelligence.length,
    metaAdsAvailable: discovered.filter((item) => item.metaAdsAvailable).length,
    enrichedSites: discovered.filter((item) => item.siteEnrichment).length,
    aiFallback: usedAiFallback,
    firecrawlCredits: credits || null,
    filterReasons,
  });

  return {
    direct,
    creativeIntelligence,
    all: discovered,
    scope: built.scope,
    discoveryRunId,
  };
}

async function persistDiscoveryResults(input: {
  database: SupabaseClient;
  workspaceId: string;
  brandId: string;
  scope: string;
  queries: string[];
  resultsReturned: number;
  resultsFiltered: number;
  filterReasons: Record<string, number>;
  rankedCount: number;
  saved: DiscoveredCompetitor[];
  firecrawlCredits: number | null;
}): Promise<string | undefined> {
  const { data: run } = await input.database
    .from("competitor_discovery_runs")
    .insert({
      workspace_id: input.workspaceId,
      brand_id: input.brandId,
      scope: input.scope,
      queries: input.queries,
      results_returned: input.resultsReturned,
      results_filtered: input.resultsFiltered,
      filter_reasons: input.filterReasons,
      ranked_count: input.rankedCount,
      saved_count: input.saved.length,
      firecrawl_credits: input.firecrawlCredits,
      status: input.saved.length ? "SUCCEEDED" : "EMPTY",
      completed_at: new Date().toISOString(),
    })
    .select("id")
    .maybeSingle();

  for (const item of input.saved) {
    const domain = item.domain ?? normalizeDomain(item.websiteUrl);
    const row = {
      workspace_id: input.workspaceId,
      brand_id: input.brandId,
      name: item.name,
      website_url: item.websiteUrl ?? null,
      domain,
      location_text: item.locationText ?? null,
      discovery_query: item.discoveryQuery ?? null,
      discovery_source: item.discoverySource,
      firecrawl_result_position: item.firecrawlResultPosition ?? null,
      competitor_type: item.competitorType ?? null,
      relevance_score: item.relevanceScore,
      ai_reason: item.aiReason,
      confidence: item.confidence,
      same_location: item.sameLocation ?? null,
      same_customer: item.sameCustomer ?? null,
      same_product_or_service: item.sameProductOrService ?? null,
      facebook_url: item.facebookUrl ?? null,
      instagram_url: item.instagramUrl ?? null,
      meta_page_id: item.metaPageId ?? null,
      meta_library_url: item.metaLibraryUrl ?? null,
      meta_ads_available: item.metaAdsAvailable,
      creative_intelligence_eligible: item.creativeIntelligenceEligible,
      is_competitor: item.isCompetitor,
      status: "PROPOSED",
      short_description: item.shortDescription ?? null,
      positioning: item.positioning ?? null,
      // Offerings are names only; EXTERNAL enrichment lives in discovery notes.
      offerings_json: item.offerings ?? [],
      raw_search_title: item.rawSearchTitle ?? null,
      raw_search_description: item.rawSearchDescription ?? null,
      raw_search_url: item.rawSearchUrl ?? null,
      last_checked_at: new Date().toISOString(),
      active: true,
      social_urls: [
        item.facebookUrl,
        item.instagramUrl,
      ].filter(Boolean) as string[],
      // Append EXTERNAL enrichment as non-claim metadata in ai_reason tail when present.
      // Full structure is also logged on the discovery run.
      updated_at: new Date().toISOString(),
      ...(item.siteEnrichment
        ? {
            ai_reason: [
              item.aiReason,
              `[EXTERNAL enrichment: ${item.siteEnrichment.pagesScraped.length} pages;`,
              `products=${item.siteEnrichment.products.length};`,
              `services=${item.siteEnrichment.services.length};`,
              `offers=${item.siteEnrichment.offers.length}]`,
            ]
              .join(" ")
              .slice(0, 800),
          }
        : {}),
    };

    if (domain) {
      await input.database.from("competitors").upsert(row, {
        onConflict: "brand_id,domain",
        ignoreDuplicates: false,
      });
    } else {
      // No domain unique key — insert if name not already present for brand.
      const { data: existing } = await input.database
        .from("competitors")
        .select("id")
        .eq("brand_id", input.brandId)
        .ilike("name", item.name)
        .maybeSingle();
      if (existing?.id) {
        await input.database
          .from("competitors")
          .update(row)
          .eq("id", existing.id);
      } else {
        await input.database.from("competitors").insert(row);
      }
    }
  }

  return run?.id;
}

/**
 * Entry used by onboarding/suggestions. Uses Firecrawl path when enabled,
 * otherwise falls back to legacy LLM → Meta-only discovery.
 */
export async function discoverCompetitorsForBrand(input: {
  brand: CompetitorDiscoveryBrandInput;
  database?: SupabaseClient;
  runPreflight?: boolean;
}): Promise<CompetitorDiscoveryResult> {
  if (
    isFirecrawlCompetitorDiscoveryEnabled() &&
    getFirecrawlCompetitorApiKey()
  ) {
    return runFirecrawlCompetitorDiscovery(input);
  }

  // Legacy path: LLM candidates, require trackable Meta (old behaviour).
  const { discoverRankedCompetitors } = await import(
    "@/lib/creative-intelligence/competitor-discovery"
  );
  const ranked = await discoverRankedCompetitors({
    ...input.brand,
    runPreflight: input.runPreflight,
    requireTrackable: true,
    limit: 5,
  });
  const all: DiscoveredCompetitor[] = ranked.map((item) => ({
    name: item.name,
    domain: item.domain,
    instagramUrl: item.likelyInstagramHandle
      ? `https://instagram.com/${item.likelyInstagramHandle}`
      : undefined,
    metaPageId: item.metaPageId,
    metaLibraryUrl: item.metaLibraryUrl,
    facebookUrl: item.facebookPageUrl,
    discoverySource: "AI_FALLBACK",
    competitorType: "INDIRECT",
    relevanceScore: item.suggestionScore,
    aiReason: item.similarityReason,
    confidence: item.confidenceScore,
    metaAdsAvailable:
      item.preflight?.status === "STRONG" ||
      item.preflight?.status === "VALID_WITH_HISTORICAL_ADS" ||
      false,
    creativeIntelligenceEligible: Boolean(item.metaPageId),
    isCompetitor: true,
    preflightStatus: item.preflight?.status,
  }));
  return {
    direct: all,
    creativeIntelligence: all.filter((item) => item.creativeIntelligenceEligible),
    all,
    scope: "ONLINE",
  };
}
