import "server-only";

import OpenAI from "openai";
import { z } from "zod";

import { getServerEnvironment } from "@/lib/config/env";

export type CompetitorSuggestion = {
  name: string;
  domain?: string;
  instagramHandle?: string;
  metaPageId?: string;
  metaLibraryUrl?: string;
  similarityReason: string;
  confidenceScore: number;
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

const suggestionSchema = z.object({
  competitors: z
    .array(
      z.object({
        name: z.string().min(2).max(120),
        domain: z.string().max(200).optional(),
        instagramHandle: z.string().max(100).optional(),
        similarityReason: z.string().min(8).max(240),
        confidenceScore: z.number().min(0).max(1),
      }),
    )
    .min(1)
    .max(5),
});

function cleanHandle(value?: string) {
  if (!value) return undefined;
  return value.replace(/^@/, "").trim().slice(0, 100) || undefined;
}

function cleanDomain(value?: string) {
  if (!value) return undefined;
  try {
    const withProtocol = value.includes("://") ? value : `https://${value}`;
    const host = new URL(withProtocol).hostname.toLowerCase().replace(/^www\./, "");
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
  const market = input.countryCode?.toUpperCase() === "US" ? "regional" : "local";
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
    name: seed.name.replace(/\b\w/g, (letter) => letter.toUpperCase()).slice(0, 120),
    customerStatus: "PROPOSED" as const,
  }));
}

function normalizeSuggestions(
  items: Array<{
    name: string;
    domain?: string;
    instagramHandle?: string;
    similarityReason: string;
    confidenceScore: number;
  }>,
  businessName: string,
): CompetitorSuggestion[] {
  const own = businessName.trim().toLowerCase();
  const seen = new Set<string>();
  return items
    .map((item) => ({
      name: item.name.trim().slice(0, 120),
      domain: cleanDomain(item.domain),
      instagramHandle: cleanHandle(item.instagramHandle),
      similarityReason: item.similarityReason.trim().slice(0, 240),
      confidenceScore: Math.max(0, Math.min(1, item.confidenceScore)),
      customerStatus: "PROPOSED" as const,
    }))
    .filter((item) => {
      const key = item.name.toLowerCase();
      if (!item.name || key === own || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 5);
}

/** Suggest 3–5 relevant competitors for Creative Intelligence onboarding. */
export async function suggestCompetitorsForBrand(
  input: CompetitorSuggestionInput,
): Promise<CompetitorSuggestion[]> {
  const env = getServerEnvironment();
  if (env.AI_MOCK_MODE === "true" || !env.OPENAI_API_KEY)
    return fallbackCompetitorSuggestions(input);

  try {
    const client = new OpenAI({ apiKey: env.OPENAI_API_KEY });
    const response = await client.responses.parse({
      model: env.OPENAI_TEXT_MODEL,
      input: [
        {
          role: "system",
          content:
            "Suggest real, relevant competitor businesses for Instagram creative research. Prefer peers of similar size and market, not only global brands. For a local service business, return local or regional peers. Never invent Meta page IDs. Return only structured JSON.",
        },
        {
          role: "user",
          content: JSON.stringify({
            businessName: input.businessName,
            industry: input.industry,
            businessType: input.businessType,
            description: input.description,
            websiteUrl: input.websiteUrl,
            targetAudience: input.targetAudience,
            offerings: input.offerings?.slice(0, 12),
            countryCode: input.countryCode ?? "GB",
            count: 3,
          }),
        },
      ],
      text: {
        format: {
          type: "json_schema",
          name: "competitor_suggestions",
          strict: true,
          schema: {
            type: "object",
            additionalProperties: false,
            required: ["competitors"],
            properties: {
              competitors: {
                type: "array",
                minItems: 3,
                maxItems: 5,
                items: {
                  type: "object",
                  additionalProperties: false,
                  required: [
                    "name",
                    "domain",
                    "instagramHandle",
                    "similarityReason",
                    "confidenceScore",
                  ],
                  properties: {
                    name: { type: "string" },
                    domain: { type: "string" },
                    instagramHandle: { type: "string" },
                    similarityReason: { type: "string" },
                    confidenceScore: { type: "number" },
                  },
                },
              },
            },
          },
        },
      },
    });
    const parsed = suggestionSchema.parse(response.output_parsed);
    const normalized = normalizeSuggestions(
      parsed.competitors.map((item) => ({
        name: item.name,
        domain: item.domain || undefined,
        instagramHandle: item.instagramHandle || undefined,
        similarityReason: item.similarityReason,
        confidenceScore: item.confidenceScore,
      })),
      input.businessName,
    );
    return normalized.length >= 3
      ? normalized
      : fallbackCompetitorSuggestions(input);
  } catch {
    return fallbackCompetitorSuggestions(input);
  }
}
