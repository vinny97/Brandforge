/**
 * Evidence-only business profile synthesis.
 * Pipeline: multi-page facts → AI (facts only) → validate → confidence gate.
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

export const synthesizedBusinessProfileSchema = z.object({
  description: z.string().max(500).nullable(),
  offerings: z.array(z.string().max(80)).max(12),
  audiences: z.array(z.string().max(80)).max(8),
  category: z.string().max(80).nullable(),
  location: z.string().max(120).nullable(),
  confidence: z.number().min(0).max(1),
  uncertaintyNotes: z.array(z.string().max(200)).max(5),
});

export type SynthesizedBusinessProfile = z.infer<
  typeof synthesizedBusinessProfileSchema
>;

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
    aboutSnippets: pack.aboutSnippets.slice(0, 5),
    // Only pass candidates that already cleared the offering score gate.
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
    uncertaintyNotes.push("Limited pages available — description may be incomplete.");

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
 * Uses structured AI when available; always falls back to deterministic facts.
 */
export async function synthesizeBusinessProfileFromEvidence(
  pack: BusinessEvidencePack,
): Promise<SynthesizedBusinessProfile> {
  const fallback = deterministicProfile(pack);

  // Not enough evidence to bother with AI — return deterministic low-confidence.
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
      system: [
        "You are BrandForge's business research analyst.",
        "Describe what this business actually sells and who it serves.",
        "Use ONLY facts supported by the supplied website evidence.",
        "Do not write marketing fluff.",
        "Do not invent products, audiences, locations, awards, or claims that are not supported.",
        "Offerings must be concrete things a customer can buy or book — never section titles, navigation labels, or welcome lines.",
        "You may ONLY choose offerings from candidateOfferings (or omit them). Never invent new offering names.",
        "If evidence is weak, set description to null, keep offerings empty, lower confidence, and explain in uncertaintyNotes.",
        "short description: one clear factual sentence, max 220 characters when present.",
        "confidence: 0–1 how sure you are the profile is correct.",
      ].join(" "),
      user: evidence,
    });

    const data = result.data;
    // Hard-filter offerings against allowlist — model cannot invent names.
    const allow = new Set(
      pack.acceptedOfferings.map((name) => name.toLowerCase()),
    );
    const modelOfferings = meaningfulOfferingCandidates(data.offerings ?? [])
      .filter((name) => allow.has(name.toLowerCase()))
      .slice(0, 12);
    const finalOfferings =
      modelOfferings.length > 0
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

    // Blend model confidence with evidence density.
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
