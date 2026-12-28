/**
 * Evidence-only business profile synthesis.
 * Pipeline: multi-page facts → OpenRouter free text → validate → confidence gate.
 * Empty/uncertain beats invented marketing copy.
 */

import { z } from "zod";
import {
  deterministicBusinessDescription,
  meaningfulOfferingCandidates,
  sourceBusinessDescription,
  validateBusinessDescription,
} from "./synthesis";
import type { BusinessEvidencePack } from "./business-facts";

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
      audiences: [],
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
  const offerings = meaningfulOfferingCandidates(pack.acceptedOfferings).slice(0, 8);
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
    audiences: [],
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
    const { completeStructuredJson } =
      await import("@/lib/ai/structured-completion");
    const evidence = packEvidenceForModel(pack);
    const FAST_HUMAN_JUDGE_MODEL = "openai/gpt-4o-mini";
    const SYNTHESIS_LLM_TIMEOUT_MS = 18_000;
    let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
    const result = await Promise.race([
      completeStructuredJson({
        schema: synthesizedBusinessProfileSchema,
        schemaName: "business_profile_from_evidence",
        purpose: "business_profile",
        // Fast, low-cost paid OpenRouter model (~2s, ~$0.0002/business) so
        // onboarding synthesis never stalls on free-tier queues.
        openRouterModel: FAST_HUMAN_JUDGE_MODEL,
        system: [
          "You are BrandForge's human-level business research analyst.",
          "You receive scraped website evidence from a small business whose website may be messy, incomplete, or built on Wix/Squarespace/WordPress.",
          "Return JSON with these keys:",
          "business_description (string|null), primary_offering (string|null),",
          "main_offerings (string[]),",
          "business_model (string|null), location_market (string|null),",
          "key_differentiators (string[]), content_safe_claims (string[]),",
          "classification (string|null), confidence (0-1 number).",
          "HUMAN-JUDGE RULE FOR OFFERINGS (CRITICAL):",
          "For every item in main_offerings and primary_offering, ask yourself like a real human:",
          "'Would a real customer actually walk in, buy, eat, drink, or book this?'",
          "STRICTLY REJECT website-builder placeholders ('I'm a product', 'Sample Product', 'Lorem ipsum'),",
          "page/section headings ('What Our Customers Say', 'Recognition Awards', 'From the Kitchen', 'Our Story', 'Gallery'),",
          "booking or nav CTAs ('Reserve Your Table Today', 'Book Now', 'All Products', 'Shop All', 'Contact Us'),",
          "temporary operational, pricing, or holiday notices ('Festive Closure Notice', 'Christmas Hours', 'Bank Holiday Closure', 'Closed Dec 24-25', 'NOTICE! PRICE INCREASE!', 'Cancellation Policy', 'Important Notice', 'Till Switch'),",
          "and broken markdown or price fragments.",
          "You may extract real concrete offerings mentioned in aboutSnippets, candidateOfferings, or weakOfferingHints, but NEVER invent anything not supported by the supplied text.",
          "If the business is a restaurant, pub, smokehouse, or café, make sure main_offerings includes their signature food/cuisine items (e.g. American BBQ, Smoked Brisket, Sharing Platters, Sunday Roast) as well as drinks if evidenced — never return only drinks when food is clearly served.",
          "Always include primary_offering as the first item in main_offerings.",
          "Use clean, natural Title Case names (2-45 chars each, max 8 items).",
          "BUSINESS DESCRIPTION RULE:",
          "Write one clear, warm, factual sentence (max 200 chars) explaining what the business actually is, where it is (town/city only — NEVER paste a full street address or postcode), and what real things customers go there for.",
          "Never use generic marketing fluff like 'helping people succeed' or 'innovative solutions'.",
          "content_safe_claims: only factual claims explicitly supported by evidence.",
          "If evidence is genuinely empty/unreadable: return null description, empty arrays, and low confidence.",
        ].join(" "),
        user: evidence,
      }).finally(() => {
        if (timeoutHandle) clearTimeout(timeoutHandle);
      }),
      new Promise<never>((_, reject) => {
        timeoutHandle = setTimeout(
          () => reject(new Error("PROFILE_SYNTHESIS_LLM_TIMEOUT")),
          SYNTHESIS_LLM_TIMEOUT_MS,
        );
      }),
    ]);

    const data = result.data as SynthesizedBusinessProfile;
    const rawCorpus = [
      ...pack.acceptedOfferings,
      ...pack.offerings.map((o) => o.name),
      ...pack.aboutSnippets,
      ...pack.keyDifferentiators,
      ...pack.claims,
      ...pack.targetCustomers,
      pack.categoryHint ?? "",
    ]
      .join(" ")
      .toLowerCase();

    // Normalize common abbreviations/synonyms so e.g. "BBQ" matches "Barbecue"
    const evidenceCorpus = `${rawCorpus} ${
      /\bbarbecue\b/.test(rawCorpus) ? "bbq" : ""
    } ${/\bbbq\b/.test(rawCorpus) ? "barbecue" : ""}`;

    const STOP_WORDS = new Set([
      "the",
      "and",
      "for",
      "our",
      "with",
      "from",
      "your",
      "all",
      "new",
    ]);

    const isGroundedInEvidence = (offering: string) => {
      const normalized = offering.toLowerCase().trim();
      if (!normalized) return false;
      if (evidenceCorpus.includes(normalized)) return true;
      const tokens = normalized
        .split(/[^a-z0-9]+/)
        .filter((token) => token.length >= 3 && !STOP_WORDS.has(token));
      if (tokens.length === 0) return false;
      const hits = tokens.filter((token) => evidenceCorpus.includes(token));
      return hits.length >= Math.ceil(tokens.length * 0.5);
    };

    const modelOfferings = meaningfulOfferingCandidates(data.offerings ?? [])
      .filter(isGroundedInEvidence)
      .slice(0, 10);

    const safeFallbackOfferings = meaningfulOfferingCandidates(
      pack.acceptedOfferings,
    ).slice(0, 8);

    let primaryOffering = data.primaryOffering?.trim() || null;
    if (primaryOffering) {
      const cleanedPrimary = meaningfulOfferingCandidates([primaryOffering])[0];
      primaryOffering =
        cleanedPrimary && isGroundedInEvidence(cleanedPrimary)
          ? cleanedPrimary
          : null;
    }

    const baseOfferings =
      modelOfferings.length > 0 ? modelOfferings : safeFallbackOfferings;

    const finalOfferings: string[] = [];
    const seenOfferings = new Set<string>();
    const pushOffering = (item: string | null | undefined) => {
      const trimmed = item?.trim();
      if (!trimmed) return;
      const key = trimmed.toLowerCase();
      if (seenOfferings.has(key)) return;
      seenOfferings.add(key);
      finalOfferings.push(trimmed);
    };
    pushOffering(primaryOffering);
    for (const item of baseOfferings) {
      pushOffering(item);
      if (finalOfferings.length >= 8) break;
    }

    if (!primaryOffering) primaryOffering = finalOfferings[0] ?? null;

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
      audiences: [],
      category: data.category?.trim() || pack.categoryHint,
      location: data.location?.trim() || pack.location,
      businessModel: data.businessModel?.trim() || pack.businessModel,
      keyDifferentiators: differentiators,
      contentSafeClaims: claims,
      confidence: Math.max(0, Math.min(1, confidence)),
      uncertaintyNotes: (data.uncertaintyNotes?.length
        ? data.uncertaintyNotes
        : fallback.uncertaintyNotes
      ).slice(0, 5),
    };
  } catch {
    return fallback;
  }
}
