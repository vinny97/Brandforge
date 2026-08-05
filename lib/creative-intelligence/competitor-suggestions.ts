import "server-only";

import {
  discoverRankedCompetitors,
  type RankedCompetitorSuggestion,
} from "@/lib/creative-intelligence/competitor-discovery";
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
};

export type CompetitorSuggestionInput = {
  businessName: string;
  industry?: string | null;
  businessType?: string | null;
  description?: string | null;
  websiteUrl?: string | null;
  targetAudience?: string | null;
  offerings?: string[];
  countryCode?: string | null;
  location?: string | null;
  region?: string | null;
};

/**
 * @deprecated Prefer returning an empty list for customer onboarding when Meta
 * tracking is not possible. Kept for unit tests of the old placeholder shape.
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

function toSuggestion(
  item: RankedCompetitorSuggestion,
): CompetitorSuggestion {
  return {
    name: item.name,
    domain: item.domain,
    instagramHandle: item.likelyInstagramHandle,
    metaPageId: item.metaPageId,
    metaLibraryUrl: item.metaLibraryUrl,
    facebookPageUrl: item.facebookPageUrl,
    similarityReason: item.similarityReason,
    confidenceScore: item.confidenceScore,
    suggestionScore: item.suggestionScore,
    availabilityLabel: item.availabilityLabel,
    preflightStatus: item.preflight?.status,
    customerStatus: "PROPOSED",
  };
}

/**
 * Suggest trackable competitors for Creative Intelligence.
 *
 * Uses LLM discovery (business type + location), resolves Meta page IDs from
 * public website signals, and only returns peers we can actually monitor in the
 * Ads Library. Returns [] when nothing trackable is found so onboarding can skip.
 */
export async function suggestCompetitorsForBrand(
  input: CompetitorSuggestionInput,
): Promise<CompetitorSuggestion[]> {
  const env = getServerEnvironment();
  if (
    env.AI_MOCK_MODE === "true" ||
    (!env.OPENAI_API_KEY && !env.GEMINI_API_KEY)
  ) {
    return [];
  }

  try {
    const hasApify = Boolean(env.APIFY_TOKEN?.trim());
    const ranked = await discoverRankedCompetitors({
      ...input,
      // Cheap resolve always; paid ad preflight when Apify is configured so we
      // can skip when pages exist but have no usable ads.
      runPreflight: hasApify,
      requireTrackable: true,
      limit: 3,
    });

    // Only surface competitors with an exact Meta page — never "Needs Meta URL" placeholders.
    const trackable = ranked
      .filter((item) => Boolean(item.metaPageId))
      .map(toSuggestion);

    return trackable;
  } catch (error) {
    console.warn("suggestCompetitorsForBrand failed", {
      message: error instanceof Error ? error.message : String(error),
    });
    return [];
  }
}
