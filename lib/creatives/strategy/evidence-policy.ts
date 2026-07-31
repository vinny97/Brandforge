import type { CreativeStrategy } from "./types";

export type EvidenceRequirement =
  | "none"
  | "brand_source_required"
  | "verified_external_source_required"
  | "user_confirmation_required";

const brandEvidenceTypes = new Set([
  "product_interface",
  "product_feature",
  "price",
  "offer",
  "date",
  "event",
  "location",
]);

const externalEvidenceTypes = new Set([
  "customer_quote",
  "customer_identity",
  "statistic",
  "business_result",
]);

const prohibitedAiRepresentation =
  /\b(dashboard|interface|screenshot|review|testimonial|customer|revenue|conversion|analytics|results?|statistics?|chart|logo|award|partnership)\b/i;

export function evidenceRequirementForStrategy(
  strategy: Pick<CreativeStrategy, "requiredEvidence">,
): EvidenceRequirement {
  if (!strategy.requiredEvidence.some((item) => item.sourceRequired))
    return "none";
  if (
    strategy.requiredEvidence.some((item) =>
      externalEvidenceTypes.has(item.type),
    )
  )
    return "verified_external_source_required";
  if (
    strategy.requiredEvidence.some((item) => brandEvidenceTypes.has(item.type))
  )
    return "brand_source_required";
  return "user_confirmation_required";
}

export function canUseAiSupportingVisual(strategy: CreativeStrategy) {
  if (!strategy.aiGeneration.allowed) return false;
  if (strategy.creativeFormat !== "ai_supporting_visual") return false;
  if (strategy.requiredEvidence.some((item) => item.sourceRequired))
    return false;
  const combined = [
    strategy.visualSubject,
    strategy.visualConcept,
    ...strategy.factualClaims,
  ].join(" ");
  return !prohibitedAiRepresentation.test(combined);
}

export function strategyRequiresManualReview(strategy: CreativeStrategy) {
  return (
    evidenceRequirementForStrategy(strategy) !== "none" ||
    strategy.aiGeneration.allowed
  );
}
