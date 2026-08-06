import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { discoverCompetitorsForBrand } from "@/lib/creative-intelligence/discovery/pipeline";
import type { DiscoveredCompetitor } from "@/lib/creative-intelligence/discovery/types";
import { getServerEnvironment } from "@/lib/config/env";

export type CompetitorSuggestion = {
  name: string;
  domain?: string;
  instagramHandle?: string;
  metaPageId?: string;
  metaLibraryUrl?: string;
  facebookPageUrl?: string;
  similarityReason: string;
  confidenceScore: number;
  suggestionScore?: number;
  availabilityLabel?: string;
  preflightStatus?: string;
  customerStatus: "PROPOSED" | "APPROVED" | "REJECTED";
  /** Direct market peer vs CI-ready Meta source */
  group?: "direct" | "creative_intelligence";
  competitorType?: string;
  metaAdsAvailable?: boolean;
  creativeIntelligenceEligible?: boolean;
  discoverySource?: string;
};

export type CompetitorSuggestionInput = {
  businessName: string;
  industry?: string | null;
  businessType?: string | null;
  businessModel?: string | null;
  description?: string | null;
  websiteUrl?: string | null;
  targetAudience?: string | null;
  offerings?: string[];
  countryCode?: string | null;
  location?: string | null;
  region?: string | null;
  workspaceId?: string | null;
  brandId?: string | null;
  database?: SupabaseClient;
};

/**
 * @deprecated Kept for unit tests of the old placeholder shape.
 */
export function fallbackCompetitorSuggestions(
  input: CompetitorSuggestionInput,
): CompetitorSuggestion[] {
  const industry = (input.industry ?? input.businessType ?? "local business")
    .trim()
    .toLowerCase();
  const audience = (input.targetAudience ?? "nearby customers").trim();
  const market =
    input.countryCode?.toUpperCase() === "US" ? "regional" : "local";
  const seeds = [
    {
      name: `${industry} specialist`,
      similarityReason: `Similar ${industry} focus and likely serves ${audience}.`,
      confidenceScore: 0.42,
    },
    {
      name: `${market} ${industry} alternative`,
      similarityReason: `Overlaps on market and service model for a ${industry} business.`,
      confidenceScore: 0.38,
    },
    {
      name: `${industry} peer brand`,
      similarityReason: `Comparable positioning for original Instagram pattern research.`,
      confidenceScore: 0.34,
    },
  ];
  return seeds.map((seed) => ({
    ...seed,
    name: seed.name
      .replace(/\b\w/g, (letter) => letter.toUpperCase())
      .slice(0, 120),
    availabilityLabel: "Add a Meta Ad Library page URL to track exact ads",
    customerStatus: "PROPOSED" as const,
  }));
}

function handleFromUrl(url?: string | null) {
  if (!url) return undefined;
  const match = url.match(/instagram\.com\/([^/?#]+)/i);
  return match?.[1]?.replace(/^@/, "") || undefined;
}

function toSuggestion(
  item: DiscoveredCompetitor,
  group: "direct" | "creative_intelligence",
): CompetitorSuggestion {
  const ci = item.creativeIntelligenceEligible;
  const ads = item.metaAdsAvailable;
  return {
    name: item.name,
    domain: item.domain,
    instagramHandle: handleFromUrl(item.instagramUrl),
    metaPageId: item.metaPageId ?? undefined,
    metaLibraryUrl: item.metaLibraryUrl ?? undefined,
    facebookPageUrl: item.facebookUrl ?? undefined,
    similarityReason: item.aiReason,
    confidenceScore: item.confidence,
    suggestionScore: item.relevanceScore,
    availabilityLabel: ci
      ? ads
        ? "Creative Intelligence ready — Meta ads found"
        : "Meta page ready — ads may be limited"
      : "Direct competitor — add Meta URL for Creative Intelligence",
    preflightStatus: item.preflightStatus,
    customerStatus: "PROPOSED",
    group,
    competitorType: item.competitorType,
    metaAdsAvailable: item.metaAdsAvailable,
    creativeIntelligenceEligible: item.creativeIntelligenceEligible,
    discoverySource: item.discoverySource,
  };
}

/**
 * Suggest competitors for onboarding.
 *
 * Firecrawl path (when enabled): live search → filter → AI rank → scrape → Meta enrich.
 * Returns direct competitors even without Meta ads; CI group is the Meta-eligible subset.
 */
export async function suggestCompetitorsForBrand(
  input: CompetitorSuggestionInput,
): Promise<CompetitorSuggestion[]> {
  const env = getServerEnvironment();
  if (env.AI_MOCK_MODE === "true") {
    return [];
  }

  try {
    const hasApify = Boolean(env.APIFY_TOKEN?.trim());
    const result = await discoverCompetitorsForBrand({
      brand: {
        workspaceId: input.workspaceId,
        brandId: input.brandId,
        businessName: input.businessName,
        industry: input.industry,
        businessType: input.businessType,
        businessModel: input.businessModel,
        description: input.description,
        websiteUrl: input.websiteUrl,
        targetAudience: input.targetAudience,
        offerings: input.offerings,
        countryCode: input.countryCode,
        location: input.location,
        region: input.region,
      },
      database: input.database,
      runPreflight: hasApify,
    });

    const direct = result.direct.map((item) => toSuggestion(item, "direct"));
    const ciKeys = new Set(
      result.creativeIntelligence.map(
        (item) => `${item.name.toLowerCase()}|${item.domain ?? ""}`,
      ),
    );

    // Prefer CI group label when eligible; keep all directs.
    return direct.map((item) => {
      const key = `${item.name.toLowerCase()}|${item.domain ?? ""}`;
      if (ciKeys.has(key) && item.creativeIntelligenceEligible) {
        return { ...item, group: "creative_intelligence" as const };
      }
      return item;
    });
  } catch (error) {
    console.warn("suggestCompetitorsForBrand failed", {
      message: error instanceof Error ? error.message : String(error),
    });
    return [];
  }
}
