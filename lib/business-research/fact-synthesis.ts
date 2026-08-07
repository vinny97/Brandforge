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
    primary_offering: z.string().max(120).nullable().optional(),
    main_offerings: z.array(z.string().max(80)).max(12).optional(),
    target_audience: z
      .union([z.array(z.string().max(80)).max(8), z.string().max(200)])
      .optional()
      .nullable(),
    business_model: z.string().max(80).nullable().optional(),
    location_market: z.string().max(120).nullable().optional(),
    location: z.string().max(120).nullable().optional(),
    key_differentiators: z.array(z.string().max(160)).max(8).optional(),
    content_safe_claims: z.array(z.string().max(160)).max(8).optional(),
    classification: z.string().max(80).nullable().optional(),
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
    const location =
      (typeof raw.location_market === "string" ? raw.location_market : null) ??
      (typeof raw.location === "string" ? raw.location : null) ??
      null;
    const category =
      (typeof raw.classification === "string" ? raw.classification : null) ??
      (typeof raw.category === "string" ? raw.category : null) ??
      null;
    return {
      description: description?.trim() || null,
      primaryOffering: raw.primary_offering?.trim() || null,
      offerings,
      audiences,
      category: category?.trim() || null,
      location: location?.trim() || null,
      businessModel: raw.business_model?.trim() || null,
      keyDifferentiators: (raw.key_differentiators ?? [])
        .map((item) => item.trim())
        .filter(Boolean)
        .slice(0, 8),
      contentSafeClaims: (raw.content_safe_claims ?? [])
        .map((item) => item.trim())
        .filter(Boolean)
        .slice(0, 8),
      confidence:
        typeof raw.confidence === "number" && Number.isFinite(raw.confidence)
          ? raw.confidence
          : 0.4,
      uncertaintyNotes: raw.uncertaintyNotes ?? [],
    };
  });

export type SynthesizedBusinessProfile = {
  description: string | null;
  primaryOffering: string | null;
  offerings: string[];
  audiences: string[];
  category: string | null;
  location: string | null;
  businessModel: string | null;
  keyDifferentiators: string[];
  contentSafeClaims: string[];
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
    businessModelHint: pack.businessModel,
    // Cleaned Firecrawl / site evidence only
    aboutSnippets: pack.aboutSnippets.slice(0, 6),
    candidateOfferings: pack.acceptedOfferings.slice(0, 20),
    targetCustomerEvidence: pack.targetCustomers.slice(0, 8),
    keyDifferentiators: pack.keyDifferentiators.slice(0, 8),
    claimsEvidence: pack.claims.slice(0, 8),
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
    primaryOffering: offerings[0] ?? null,
    offerings,
    audiences,
    category: pack.categoryHint,
    location: pack.location,
    businessModel: pack.businessModel,
    keyDifferentiators: pack.keyDifferentiators.slice(0, 6),
    contentSafeClaims: pack.claims.slice(0, 6),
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
        "You receive cleaned website evidence (Firecrawl multi-page text + structured facts).",
        "Return JSON with these keys:",
        "business_description (string|null), primary_offering (string|null),",
        "main_offerings (string[]), target_audience (string[]),",
        "business_model (string|null), location_market (string|null),",
        "key_differentiators (string[]), content_safe_claims (string[]),",
        "classification (string|null), confidence (0-1 number).",
        "HARD RULE: Use only supplied evidence. If evidence is missing, return null/empty rather than infer.",
        "Do not write marketing fluff. Do not invent products, audiences, locations, or claims.",
        "main_offerings / primary_offering: concrete things a customer can buy or book.",
        "Prefer names from candidateOfferings. Never invent offerings not in evidence.",
        "Never use section titles like 'From the Café', 'Our Solutions', or welcome lines.",
        "Never use generic phrases like 'helping people succeed' or 'innovative solutions'.",
        "content_safe_claims: only claims explicitly supported by evidence (not invented).",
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
      .filter(
        (tag) =>
          !/^(?:the people you serve|people you serve|customers|users|everyone|people|businesses|clients)$/i.test(
            tag,
          ),
      )
      .slice(0, 6);
    const finalAudiences =
      audiences.length > 0
        ? audiences
        : pack.targetCustomers.length > 0
          ? pack.targetCustomers.slice(0, 5)
          : fallback.audiences;

    let primaryOffering = data.primaryOffering?.trim() || null;
    if (
      primaryOffering &&
      allow.size > 0 &&
      !allow.has(primaryOffering.toLowerCase())
    ) {
      primaryOffering = null;
    }
    if (!primaryOffering) primaryOffering = finalOfferings[0] ?? null;

    const differentiators = (
      data.keyDifferentiators?.length
        ? data.keyDifferentiators
        : pack.keyDifferentiators
    )
      .map((item) => item.trim())
      .filter((item) => item.length >= 4 && item.length <= 160)
      .slice(0, 6);
    const claims = (
      data.contentSafeClaims?.length ? data.contentSafeClaims : pack.claims
    )
      .map((item) => item.trim())
      .filter((item) => item.length >= 4 && item.length <= 160)
      .slice(0, 6);

    let confidence = Number.isFinite(data.confidence)
      ? data.confidence
      : fallback.confidence;
    if (!description) confidence = Math.min(confidence, 0.4);
    if (finalOfferings.length === 0) confidence = Math.min(confidence, 0.45);
    if (pack.pageCount >= 3 && description && finalOfferings.length >= 2) {
      confidence = Math.max(confidence, 0.55);
    }
    if (
      pack.extractionConfidence != null &&
      pack.extractionConfidence >= 0.6 &&
      description &&
      finalOfferings.length >= 1
    ) {
      confidence = Math.max(confidence, 0.58);
    }

    return {
      description,
      primaryOffering,
      offerings: finalOfferings,
      audiences: finalAudiences,
      category: data.category?.trim() || pack.categoryHint,
      location: data.location?.trim() || pack.location,
      businessModel: data.businessModel?.trim() || pack.businessModel,
      keyDifferentiators: differentiators,
      contentSafeClaims: claims,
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
