/**
 * Evidence-only business profile synthesis.
 * Pipeline: multi-page facts → OpenRouter free text → validate → confidence gate.
 * Empty/uncertain beats invented marketing copy.
 */

import { z } from "zod";
import {
  deterministicBusinessDescription,
  meaningfulOfferingCandidates,
  proposeAudienceCandidates,
  serializeAudienceTags,
  sourceBusinessDescription,
  validateBusinessDescription,
} from "./synthesis";
import type { BusinessEvidencePack } from "./business-facts";
import { DEFAULT_OPENROUTER_TEXT_MODEL } from "@/lib/ai/openrouter-text-client";

/**
 * Schema returned by OpenRouter free-model synthesis.
 * Field names match the product contract; aliases accepted for resilience.
 */
export const synthesizedBusinessProfileSchema = z
  .object({
    business_description: z.string().max(500).nullable().optional(),
    main_offerings: z.array(z.string().max(80)).max(12).optional(),
    target_audience: z
      .union([z.array(z.string().max(80)).max(8), z.string().max(200)])
      .optional()
      .nullable(),
    location: z.string().max(120).nullable().optional(),
    confidence: z.number().min(0).max(1).optional(),
    // Legacy / alternate keys some models emit
    description: z.string().max(500).nullable().optional(),
    offerings: z.array(z.string().max(80)).max(12).optional(),
    audiences: z.array(z.string().max(80)).max(8).optional(),
    category: z.string().max(80).nullable().optional(),
    uncertaintyNotes: z.array(z.string().max(200)).max(5).optional(),
  })
  .transform((raw) => {
    const description =
      (typeof raw.business_description === "string"
        ? raw.business_description
        : null) ??
      (typeof raw.description === "string" ? raw.description : null) ??
      null;
    const offerings = raw.main_offerings ?? raw.offerings ?? [];
    let audiences: string[] = [];
    if (Array.isArray(raw.target_audience)) {
      audiences = raw.target_audience;
    } else if (typeof raw.target_audience === "string" && raw.target_audience.trim()) {
      audiences = raw.target_audience
        .split(/\s*\|\s*|\n+/)
        .map((part) => part.trim())
        .filter(Boolean);
    } else if (Array.isArray(raw.audiences)) {
      audiences = raw.audiences;
    }
    return {
      description: description?.trim() || null,
      offerings,
      audiences,
      category: raw.category?.trim() || null,
      location: raw.location?.trim() || null,
      confidence:
        typeof raw.confidence === "number" && Number.isFinite(raw.confidence)
          ? raw.confidence
          : 0.4,
      uncertaintyNotes: raw.uncertaintyNotes ?? [],
    };
  });

export type SynthesizedBusinessProfile = {
  description: string | null;
  offerings: string[];
  audiences: string[];
  category: string | null;
  location: string | null;
  confidence: number;
  uncertaintyNotes: string[];
};

export type ProfileConfidenceLevel = "HIGH" | "MEDIUM" | "LOW";

export function confidenceLevel(score: number): ProfileConfidenceLevel {
  if (score >= 0.72) return "HIGH";
  if (score >= 0.48) return "MEDIUM";
  return "LOW";
}

function packEvidenceForModel(pack: BusinessEvidencePack) {
  return {
    businessName: pack.businessName,
    pageCount: pack.pageCount,
    sourceUrls: pack.sourceUrls.slice(0, 10),
    categoryHint: pack.categoryHint,
    locationHint: pack.location,
    // Cleaned Firecrawl / site evidence only
    aboutSnippets: pack.aboutSnippets.slice(0, 6),
    candidateOfferings: pack.acceptedOfferings.slice(0, 20),
    weakOfferingHints: pack.offerings
      .filter((o) => !o.accept && o.score >= 0.35)
      .slice(0, 8)
      .map((o) => o.name),
  };
}

function deterministicProfile(
  pack: BusinessEvidencePack,
): SynthesizedBusinessProfile {
  const offerings = pack.acceptedOfferings.slice(0, 8);
  const about =
    pack.aboutSnippets
      .map((snippet) => sourceBusinessDescription(snippet))
      .find(Boolean) ?? null;

  let description =
    about ??
    deterministicBusinessDescription({
      name: pack.businessName,
      category: pack.categoryHint,
      products: offerings,
      services: [],
      location: pack.location,
      sourceDescription: pack.aboutSnippets[0] ?? null,
    });

  if (description) {
    const check = validateBusinessDescription({
      description,
      hasOfferingEvidence: Boolean(offerings.length || pack.categoryHint),
    });
    description = check.valid ? (check.description ?? null) : null;
  }

  const audiences = proposeAudienceCandidates({
    sourceTexts: pack.aboutSnippets,
    category: pack.categoryHint,
    products: offerings,
    services: [],
    location: pack.location,
    name: pack.businessName,
  }).slice(0, 5);

  let confidence = 0.25;
  if (description) confidence += 0.25;
  if (offerings.length >= 2) confidence += 0.25;
  else if (offerings.length === 1) confidence += 0.12;
  if (pack.pageCount >= 3) confidence += 0.12;
  if (pack.aboutSnippets.length >= 1) confidence += 0.08;
  if (pack.location) confidence += 0.05;
  if (!description && offerings.length === 0) confidence = 0.15;

  const uncertaintyNotes: string[] = [];
  if (!description)
    uncertaintyNotes.push("Could not draft a confident business description.");
  if (offerings.length === 0)
    uncertaintyNotes.push("No clear products or services found on the site.");
  if (pack.pageCount < 2)
    uncertaintyNotes.push(
      "Limited pages available — description may be incomplete.",
    );

  return {
    description,
    offerings,
    audiences,
    category: pack.categoryHint,
    location: pack.location,
    confidence: Math.min(1, confidence),
    uncertaintyNotes,
  };
}

/**
 * Synthesize a customer-facing profile from multi-page evidence only.
 * Uses OpenRouter free models (`openrouter/free`) for text; deterministic fallback.
 */
export async function synthesizeBusinessProfileFromEvidence(
  pack: BusinessEvidencePack,
): Promise<SynthesizedBusinessProfile> {
  const fallback = deterministicProfile(pack);

  if (pack.pageCount === 0 && pack.acceptedOfferings.length === 0) {
    return { ...fallback, confidence: Math.min(fallback.confidence, 0.2) };
  }

  try {
    const { completeStructuredJson } = await import(
      "@/lib/ai/structured-completion"
    );
    const evidence = packEvidenceForModel(pack);
    const result = await completeStructuredJson({
      schema: synthesizedBusinessProfileSchema,
      schemaName: "business_profile_from_evidence",
      purpose: "business_profile",
      // Vertex uses GEMINI_BUSINESS_PROFILE_MODEL; OpenRouter free is fallback.
      openRouterModel: DEFAULT_OPENROUTER_TEXT_MODEL,
      system: [
        "You are BrandForge's business research analyst.",
        "You receive cleaned website evidence (Firecrawl multi-page text).",
        "Return JSON with exactly these keys:",
        "business_description (string|null), main_offerings (string[]),",
        "target_audience (string[]), location (string|null), confidence (0-1 number).",
        "Describe what this business actually sells and who it serves.",
        "Use ONLY facts supported by the supplied evidence.",
        "Do not write marketing fluff. Do not invent products, audiences, or locations.",
        "main_offerings: concrete things a customer can buy or book.",
        "Prefer names from candidateOfferings. Never invent offerings not in evidence.",
        "Never use section titles like 'From the Café', 'Our Solutions', or welcome lines.",
        "business_description: one clear factual sentence, max 220 characters when present.",
        "If evidence is weak: null description, empty arrays, low confidence.",
      ].join(" "),
      user: evidence,
    });

    const data = result.data as SynthesizedBusinessProfile;
    const allow = new Set(
      pack.acceptedOfferings.map((name) => name.toLowerCase()),
    );
    const modelOfferings = meaningfulOfferingCandidates(data.offerings ?? [])
      .filter((name) => allow.size === 0 || allow.has(name.toLowerCase()))
      .slice(0, 12);
    // If allowlist exists, never invent; if model returns nothing valid use pack.
    const finalOfferings =
      allow.size > 0
        ? modelOfferings.length > 0
          ? modelOfferings.filter((name) => allow.has(name.toLowerCase()))
          : pack.acceptedOfferings.slice(0, 8)
        : modelOfferings.length > 0
          ? modelOfferings
          : pack.acceptedOfferings.slice(0, 8);

    let description = data.description?.trim() || null;
    if (description) {
      const check = validateBusinessDescription({
        description,
        hasOfferingEvidence: Boolean(
          finalOfferings.length || data.category || pack.categoryHint,
        ),
      });
      description = check.valid ? (check.description ?? null) : null;
    }
    if (!description) description = fallback.description;

    const audiences = (data.audiences ?? [])
      .map((tag) => tag.trim())
      .filter((tag) => tag.length >= 4 && tag.length <= 80)
      .filter((tag) => !/,/.test(tag) || !/\band\b/i.test(tag))
      .slice(0, 6);
    const finalAudiences =
      audiences.length > 0 ? audiences : fallback.audiences;

    let confidence = Number.isFinite(data.confidence)
      ? data.confidence
      : fallback.confidence;
    if (!description) confidence = Math.min(confidence, 0.4);
    if (finalOfferings.length === 0) confidence = Math.min(confidence, 0.45);
    if (pack.pageCount >= 3 && description && finalOfferings.length >= 2) {
      confidence = Math.max(confidence, 0.55);
    }

    return {
      description,
      offerings: finalOfferings,
      audiences: finalAudiences,
      category: data.category?.trim() || pack.categoryHint,
      location: data.location?.trim() || pack.location,
      confidence: Math.max(0, Math.min(1, confidence)),
      uncertaintyNotes: (
        data.uncertaintyNotes?.length
          ? data.uncertaintyNotes
          : fallback.uncertaintyNotes
      ).slice(0, 5),
    };
  } catch {
    return fallback;
  }
}

export function serializeProfileAudience(profile: SynthesizedBusinessProfile) {
  return serializeAudienceTags(profile.audiences);
}
