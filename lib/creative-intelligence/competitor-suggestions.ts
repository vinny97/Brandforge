import "server-only";

import {
  discoverRankedCompetitors,
  generateCompetitorCandidates,
  rankCompetitorSuggestions,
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
};

/**
 * Deterministic peer suggestions when the model is unavailable. These stay
 * category-level so the customer can rename or replace them before collection.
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
 * Suggest the best verified competitor candidates for Creative Intelligence.
 *
 * Internally generates ~8–10 candidates, attempts cheap page resolution from
 * websites, ranks them, and returns the top three. Expensive Apify preflight is
 * off by default so onboarding stays fast and cheap.
 */
export async function suggestCompetitorsForBrand(
  input: CompetitorSuggestionInput,
): Promise<CompetitorSuggestion[]> {
  const env = getServerEnvironment();
  if (
    env.AI_MOCK_MODE === "true" ||
    (!env.OPENAI_API_KEY && !env.GEMINI_API_KEY)
  )
    return fallbackCompetitorSuggestions(input);

  try {
    // Onboarding path: generate + resolve + rank without paid preflight.
    // Preflight can be enabled later for admin smoke or post-onboarding refresh.
    const ranked = await discoverRankedCompetitors({
      ...input,
      runPreflight: false,
      limit: 3,
    });
    if (ranked.length >= 3) return ranked.map(toSuggestion);

    // If discovery returned fewer than 3, fill from raw candidates.
    const candidates = await generateCompetitorCandidates(input);
    const filled = rankCompetitorSuggestions(candidates)
      .slice(0, 3)
      .map(toSuggestion);
    return filled.length >= 3 ? filled : fallbackCompetitorSuggestions(input);
  } catch {
    return fallbackCompetitorSuggestions(input);
  }
}
