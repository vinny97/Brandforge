import type { CandidateOpportunity, ScoredOpportunity } from "./types";

/**
 * Customer-facing recommendations need more than a timely external signal.
 * A weather forecast, fixture or calendar date can only be shown when it is
 * tied to a concrete, verified part of the customer's business.
 */
export const minimumOpportunityScore = 40;
export const minimumOpportunityConfidence = 0.8;

const externalSources = new Set([
  "OPEN_METEO",
  "THESPORTSDB",
  "NAGER_DATE",
  "BRANDFORGE_CALENDAR",
]);
const contextualSources = new Set([...externalSources, "CUSTOMER_LOCAL_EVENT"]);

function sourceParts(candidate: CandidateOpportunity) {
  return candidate.source.split("+");
}

function containsStaleContext(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  if (Array.isArray(value)) return value.some(containsStaleContext);
  const record = value as Record<string, unknown>;
  if (record.freshness && typeof record.freshness === "object") {
    const freshness = record.freshness as Record<string, unknown>;
    if (freshness.stale === true) return true;
  }
  return Object.values(record).some(containsStaleContext);
}

export function hasVerifiedBusinessSupport(candidate: CandidateOpportunity) {
  if (
    candidate.supports?.some((support) =>
      ["PRODUCT", "SERVICE", "CAMPAIGN", "SEASONAL_PRODUCT", "LOCAL_EVENT"].includes(
        support.type,
      ),
    )
  )
    return true;
  return Boolean(
    candidate.products?.length ||
      candidate.services?.length ||
      candidate.matches.seasonalProduct,
  );
}

export function isEligibleOpportunity(candidate: ScoredOpportunity) {
  const hasContextualSignal = sourceParts(candidate).some((source) =>
    contextualSources.has(source),
  );
  if (candidate.confidence < minimumOpportunityConfidence) return false;
  if (candidate.score < minimumOpportunityScore) return false;
  if (containsStaleContext(candidate.context)) return false;

  // Internal website and seasonal candidates are already grounded in a
  // customer-approved offering. External signals need that same grounding.
  if (hasContextualSignal && !hasVerifiedBusinessSupport(candidate)) return false;
  return hasVerifiedBusinessSupport(candidate) || !hasContextualSignal;
}
