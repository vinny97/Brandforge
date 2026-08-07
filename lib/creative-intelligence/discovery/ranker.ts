import "server-only";

import { z } from "zod";
import { completeStructuredJson } from "@/lib/ai/structured-completion";
import { getCompetitorMinRelevanceScore } from "@/lib/config/features";
import type {
  CompetitorDiscoveryBrandInput,
  FilteredSearchHit,
  RankedCandidate,
} from "./types";

const rankSchema = z.object({
  rankings: z.array(
    z.object({
      url: z.string().min(4),
      is_competitor: z.boolean(),
      competitor_type: z.enum([
        "DIRECT_LOCAL",
        "DIRECT_ONLINE",
        "REGIONAL",
        "NATIONAL",
        "ASPIRATIONAL",
        "INDIRECT",
        "NOT_RELEVANT",
      ]),
      relevance_score: z.number().min(0).max(1),
      reason: z.string().min(4).max(400),
      same_location: z.boolean(),
      same_customer: z.boolean(),
      same_product_or_service: z.boolean(),
      confidence: z.number().min(0).max(1),
    }),
  ),
});

/**
 * Rank Firecrawl-filtered candidates only. Must not invent new competitors.
 */
export async function rankCompetitorCandidates(input: {
  brand: CompetitorDiscoveryBrandInput;
  candidates: FilteredSearchHit[];
  model?: string;
  minScore?: number;
}): Promise<RankedCandidate[]> {
  if (!input.candidates.length) return [];

  const minScore = input.minScore ?? getCompetitorMinRelevanceScore();
  const byUrl = new Map(
    input.candidates.map((item) => [item.url.toLowerCase(), item]),
  );

  const completed = await completeStructuredJson({
    schema: rankSchema,
    schemaName: "competitor_rankings",
    openRouterModel: input.model ?? process.env.COMPETITOR_RANKING_MODEL,
    system: [
      "You rank competitor candidates from live web search for BrandForge.",
      "You MUST only rank candidates supplied in the input. Never invent new business names or URLs.",
      "Return one ranking object per input candidate using the exact candidate url.",
      "Mark directories, marketplaces, news listicles, Facebook groups, Reddit threads, and unrelated brands as NOT_RELEVANT.",
      "Classify as DIRECT_LOCAL / DIRECT_ONLINE (true peers), INDIRECT (adjacent), ASPIRATIONAL (inspiration-only), or NOT_RELEVANT.",
      "Prefer direct peers serving similar customers and products/services.",
      "For local businesses, prefer same city/region. For SaaS/ecommerce, prefer category peers not local shops.",
      "Give a short reason and confidence. Never invent missing evidence.",
    ].join(" "),
    user: {
      brand: {
        name: input.brand.businessName,
        industry: input.brand.industry,
        businessType: input.brand.businessType,
        description: input.brand.description,
        websiteUrl: input.brand.websiteUrl,
        targetAudience: input.brand.targetAudience,
        offerings: input.brand.offerings?.slice(0, 12),
        location: input.brand.location,
        region: input.brand.region,
        countryCode: input.brand.countryCode,
      },
      candidates: input.candidates.map((item) => ({
        title: item.title,
        description: item.description,
        url: item.url,
        domain: item.domain,
        position: item.position,
      })),
    },
  });

  const ranked: RankedCandidate[] = [];
  for (const row of completed.data.rankings) {
    const source = byUrl.get(row.url.trim().toLowerCase());
    if (!source) continue; // discard invented URLs
    if (!row.is_competitor || row.competitor_type === "NOT_RELEVANT") continue;
    if (row.relevance_score < minScore) continue;
    ranked.push({
      ...source,
      is_competitor: true,
      competitor_type: row.competitor_type,
      relevance_score: row.relevance_score,
      reason: row.reason.trim().slice(0, 400),
      same_location: row.same_location,
      same_customer: row.same_customer,
      same_product_or_service: row.same_product_or_service,
      confidence: row.confidence,
    });
  }

  // If the model only ranked a subset, keep high-signal unranked filtered hits
  // only when we have almost nothing (avoid inventing).
  ranked.sort((a, b) => b.relevance_score - a.relevance_score);
  return ranked;
}
