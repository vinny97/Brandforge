import type { CreativePatternFamily } from "./types";

/**
 * Maps abstract creative-intelligence pattern families onto BrandForge
 * template categories used by quick-create selection.
 */
export const patternFamilyTemplateCategories: Record<
  CreativePatternFamily,
  string[]
> = {
  NUMBERED_EDUCATIONAL: ["LIST", "EDUCATIONAL_TIP", "FEATURE_SPOTLIGHT"],
  PROBLEM_SOLUTION: ["EDUCATIONAL_TIP", "FEATURE_SPOTLIGHT", "CALL_TO_ACTION"],
  COMPARISON: ["LIST", "FEATURE_SPOTLIGHT", "PRODUCT_SHOWCASE"],
  FEATURE_BREAKDOWN: ["FEATURE_SPOTLIGHT", "PRODUCT_SHOWCASE", "LIST"],
  TESTIMONIAL_PROOF: ["TESTIMONIAL", "CUSTOMER_RESULT", "QUOTE"],
  OFFER_ANNOUNCEMENT: ["OFFER", "ANNOUNCEMENT", "CALL_TO_ACTION"],
};

export type PatternVariationAngle =
  | "education"
  | "problem_solution"
  | "proof_or_offer";

export const PATTERN_VARIATION_ANGLES: Array<{
  angle: PatternVariationAngle;
  label: string;
  instruction: string;
}> = [
  {
    angle: "education",
    label: "Educational",
    instruction:
      "Variation angle: practical education. Teach one useful idea with a numbered or step-led structure and an original brand-specific CTA.",
  },
  {
    angle: "problem_solution",
    label: "Problem and solution",
    instruction:
      "Variation angle: problem and solution. Open on a real customer pain, explain why it matters, then introduce this brand’s substantiated solution.",
  },
  {
    angle: "proof_or_offer",
    label: "Proof or offer",
    instruction:
      "Variation angle: proof or announcement. Lead with verified proof or a real current offer/news item, never invent testimonials or prices.",
  },
];

export function categoryForPatternFamily(family?: string | null) {
  switch (family) {
    case "NUMBERED_EDUCATIONAL":
      return "LIST" as const;
    case "PROBLEM_SOLUTION":
      return "EDUCATIONAL_TIP" as const;
    case "COMPARISON":
      return "FEATURE_SPOTLIGHT" as const;
    case "FEATURE_BREAKDOWN":
      return "FEATURE_SPOTLIGHT" as const;
    case "TESTIMONIAL_PROOF":
      return "TESTIMONIAL" as const;
    case "OFFER_ANNOUNCEMENT":
      return "OFFER" as const;
    default:
      return "EDUCATIONAL_TIP" as const;
  }
}

export function variationInstruction(angle: PatternVariationAngle) {
  return (
    PATTERN_VARIATION_ANGLES.find((item) => item.angle === angle)
      ?.instruction ?? PATTERN_VARIATION_ANGLES[0]!.instruction
  );
}
