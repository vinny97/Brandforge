/**
 * Abstract competitor creatives into strategy patterns.
 *
 * BrandForge must never copy competitor ads verbatim.
 * Competitor creative → strategy pattern → adapt to customer facts → original content.
 */

import type { CreativeAnalysisResult, CreativePatternFamily } from "./types";

export type CreativeStrategyPatternKey =
  | "limited_time_offer"
  | "urgency"
  | "social_proof"
  | "comparison"
  | "feature_demo"
  | "problem_solution"
  | "before_after"
  | "educational_hook"
  | "seasonal_promotion"
  | "testimonial_proof"
  | "offer_announcement"
  | "feature_breakdown"
  | "numbered_educational";

export type CreativeStrategyPattern = {
  pattern: CreativeStrategyPatternKey;
  hookStyle: string;
  visualFormat: string;
  ctaStyle: string;
  family: CreativePatternFamily;
  confidence: number;
  /** Always EXTERNAL when derived from competitor ads. */
  sourceScope: "EXTERNAL";
  /** Why this pattern may work — abstract, never copy. */
  whyItMayWork: string;
  /** Adaptation guidance for generation — customer facts only. */
  adaptationGuidance: string;
};

function has(text: string, pattern: RegExp) {
  return pattern.test(text);
}

/**
 * Map analysed competitor creative signals to abstract strategy patterns.
 * Does not retain source copy, claims, or distinctive wording.
 */
export function abstractCreativeStrategyPatterns(
  analysis: Pick<
    CreativeAnalysisResult,
    | "objective"
    | "hookType"
    | "hookFormula"
    | "painPoint"
    | "desiredOutcome"
    | "proofMechanism"
    | "ctaStyle"
    | "visualStyle"
    | "layoutStyle"
    | "primaryAngle"
    | "secondaryAngles"
    | "format"
    | "confidenceScore"
  > & {
    family?: CreativePatternFamily | null;
  },
): CreativeStrategyPattern[] {
  const blob = [
    analysis.hookType,
    analysis.hookFormula,
    analysis.painPoint,
    analysis.desiredOutcome,
    analysis.proofMechanism,
    analysis.ctaStyle,
    analysis.primaryAngle,
    ...(analysis.secondaryAngles ?? []),
    ...(analysis.visualStyle ?? []),
    ...(analysis.layoutStyle ?? []),
    analysis.objective,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  const confidence = Math.max(
    0.35,
    Math.min(0.95, Number(analysis.confidenceScore) || 0.55),
  );
  const patterns: CreativeStrategyPattern[] = [];
  const push = (
    pattern: CreativeStrategyPatternKey,
    family: CreativePatternFamily,
    why: string,
    adapt: string,
    hookStyle: string,
  ) => {
    if (patterns.some((item) => item.pattern === pattern)) return;
    patterns.push({
      pattern,
      hookStyle,
      visualFormat:
        analysis.format === "CAROUSEL"
          ? "multi_slide_story"
          : analysis.layoutStyle?.[0] || "single_image_message",
      ctaStyle: analysis.ctaStyle || "learn_more",
      family,
      confidence,
      sourceScope: "EXTERNAL",
      whyItMayWork: why,
      adaptationGuidance: adapt,
    });
  };

  if (
    has(blob, /limited|deadline|ends? soon|today only|last chance|countdown/) ||
    has(blob, /urgency/)
  ) {
    push(
      "urgency",
      "OFFER_ANNOUNCEMENT",
      "Time pressure focuses attention when the offer is real and finite.",
      "Only use urgency when the customer has a genuine deadline or limited availability.",
      "urgency",
    );
    push(
      "limited_time_offer",
      "OFFER_ANNOUNCEMENT",
      "Clear time-bound offers convert when the deal is verifiable.",
      "Use only customer-confirmed prices, promos, and end dates — never invent discounts.",
      "offer_window",
    );
  }

  if (
    has(blob, /testimonial|review|rating|social proof|customer stor|case study/) ||
    analysis.objective === "SOCIAL_PROOF"
  ) {
    push(
      "social_proof",
      "TESTIMONIAL_PROOF",
      "Peer proof reduces risk for hesitant buyers.",
      "Only use customer-approved testimonials or verified first-party proof.",
      "social_proof",
    );
    push(
      "testimonial_proof",
      "TESTIMONIAL_PROOF",
      "Specific customer outcomes are more credible than generic praise.",
      "Quote only verified, approved customer words from Brand Knowledge.",
      "proof_quote",
    );
  }

  if (has(blob, /vs\.?|versus|compar|alternative|before.?after|old way|new way/)) {
    push(
      "comparison",
      "COMPARISON",
      "Side-by-side structure clarifies trade-offs quickly.",
      "Compare using the customer’s real differentiators — never name or mimic competitors.",
      "comparison",
    );
    if (has(blob, /before.?after|transformation/)) {
      push(
        "before_after",
        "COMPARISON",
        "Transformation framing shows the journey from problem to result.",
        "Use only real before/after evidence the customer owns or has approved.",
        "transformation",
      );
    }
  }

  if (
    has(blob, /feature|demo|product tour|how it works|breakdown|screenshot/) ||
    analysis.objective === "EDUCATION"
  ) {
    push(
      "feature_demo",
      "FEATURE_BREAKDOWN",
      "Concrete product proof beats vague benefit claims.",
      "Show the customer’s real product, UI, or service evidence only.",
      "feature_demo",
    );
    push(
      "feature_breakdown",
      "FEATURE_BREAKDOWN",
      "Chunked features help scanners absorb value.",
      "List only features supported by the customer’s website or confirmed knowledge.",
      "feature_list",
    );
  }

  if (
    has(blob, /problem|pain|struggle|without|stop|finally/) ||
    analysis.objective === "LEAD_GEN"
  ) {
    push(
      "problem_solution",
      "PROBLEM_SOLUTION",
      "Pain-first hooks create relevance before the pitch.",
      "Ground the pain and solution in the customer’s real audience and offering.",
      "problem_first",
    );
  }

  if (
    has(blob, /tip|how to|guide|learn|mistake|step|reason|number|list/) ||
    analysis.objective === "EDUCATION"
  ) {
    push(
      "educational_hook",
      "NUMBERED_EDUCATIONAL",
      "Useful education earns attention without hard selling.",
      "Teach one idea from the customer’s expertise or FAQ evidence.",
      "education",
    );
    push(
      "numbered_educational",
      "NUMBERED_EDUCATIONAL",
      "Numbered structure improves scannability and save-worthiness.",
      "Use numbered points only when the customer has real steps or tips to share.",
      "numbered_list",
    );
  }

  if (
    has(blob, /season|holiday|summer|winter|black friday|christmas|new year/) ||
    analysis.objective === "PROMOTION"
  ) {
    push(
      "seasonal_promotion",
      "OFFER_ANNOUNCEMENT",
      "Seasonal framing ties the brand to a timely moment.",
      "Only promote seasons/events relevant to the customer’s calendar and offers.",
      "seasonal",
    );
    push(
      "offer_announcement",
      "OFFER_ANNOUNCEMENT",
      "Clear offer announcements convert when the deal is real.",
      "Announce only customer-confirmed offers and CTAs.",
      "offer",
    );
  }

  // Family fallback when no keyword matched.
  if (!patterns.length) {
    const family = analysis.family ?? "PROBLEM_SOLUTION";
    const map: Record<CreativePatternFamily, CreativeStrategyPatternKey> = {
      NUMBERED_EDUCATIONAL: "numbered_educational",
      PROBLEM_SOLUTION: "problem_solution",
      COMPARISON: "comparison",
      FEATURE_BREAKDOWN: "feature_breakdown",
      TESTIMONIAL_PROOF: "testimonial_proof",
      OFFER_ANNOUNCEMENT: "offer_announcement",
    };
    push(
      map[family],
      family,
      "Abstract structure that can be adapted to a different brand.",
      "Rebuild the idea with the customer’s own facts, assets, and voice only.",
      analysis.hookType || "generic",
    );
  }

  return patterns.slice(0, 4);
}

/** Flatten pattern keys for storage on creative_patterns.use_cases. */
export function strategyPatternKeysForStorage(
  patterns: CreativeStrategyPattern[],
): string[] {
  return [...new Set(patterns.map((item) => item.pattern))];
}
