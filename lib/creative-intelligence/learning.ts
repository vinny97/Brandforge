export type PatternUsageOutcome =
  | "APPROVED"
  | "REJECTED"
  | "CANCELLED"
  | "SCHEDULED"
  | "PUBLISHED"
  | "AUTOPILOT_QUEUED"
  | "GENERATED";

/**
 * Converts sparse usage outcomes into a 0–100 history score.
 * Fewer than 3 outcomes stays neutral so tiny samples do not overfit.
 */
export function approvalHistoryScore(
  outcomes: Array<string | null | undefined>,
): { score: number; sampleSize: number; note: string } {
  const relevant = outcomes
    .map((value) => value?.toUpperCase())
    .filter((value): value is string => Boolean(value));
  const sampleSize = relevant.filter((value) =>
    ["APPROVED", "REJECTED", "SCHEDULED", "PUBLISHED", "CANCELLED"].includes(
      value,
    ),
  ).length;
  if (sampleSize < 3)
    return {
      score: 70,
      sampleSize,
      note: "Not enough approval history yet — score kept neutral.",
    };

  let points = 0;
  let weight = 0;
  for (const outcome of relevant) {
    if (outcome === "APPROVED" || outcome === "SCHEDULED" || outcome === "PUBLISHED") {
      points += 1;
      weight += 1;
    } else if (outcome === "REJECTED") {
      points -= 1;
      weight += 1;
    } else if (outcome === "CANCELLED") {
      points -= 0.25;
      weight += 0.5;
    }
  }
  if (!weight)
    return {
      score: 70,
      sampleSize,
      note: "No decisive approval outcomes yet — score kept neutral.",
    };
  const ratio = points / weight; // -1..1
  const score = Math.max(5, Math.min(100, Math.round(70 + ratio * 30)));
  return {
    score,
    sampleSize,
    note:
      score >= 80
        ? "Customers tend to approve this pattern."
        : score <= 50
          ? "This pattern is rejected more often than average."
          : "Mixed approval history so far.",
  };
}

/**
 * Maps sparse performance feedback onto a 0–100 score.
 * Fewer than 3 reported outcomes stays neutral.
 */
export function performanceHistoryScore(
  outcomes: Array<string | null | undefined>,
): { score: number; sampleSize: number; note: string } {
  const relevant = outcomes
    .map((value) => value?.toUpperCase())
    .filter((value): value is string => Boolean(value));
  const sampleSize = relevant.filter((value) =>
    ["OUTPERFORMED", "ON_TARGET", "UNDERPERFORMED"].includes(value),
  ).length;
  if (sampleSize < 3)
    return {
      score: 70,
      sampleSize,
      note: "Not enough Instagram performance samples yet — score kept neutral.",
    };

  let points = 0;
  for (const outcome of relevant) {
    if (outcome === "OUTPERFORMED") points += 1;
    else if (outcome === "UNDERPERFORMED") points -= 1;
  }
  const ratio = points / sampleSize;
  const score = Math.max(5, Math.min(100, Math.round(70 + ratio * 30)));
  return {
    score,
    sampleSize,
    note:
      score >= 80
        ? "This pattern tends to perform well after publish."
        : score <= 50
          ? "This pattern underperforms more often than average."
          : "Mixed performance so far.",
  };
}

export function productServiceFitScore(input: {
  offerings: string[];
  patternBusinessTypes: string[];
  patternUseCases: string[];
  brandIndustry?: string | null;
  brandDescription?: string | null;
}): number {
  const haystack = [
    input.brandIndustry ?? "",
    input.brandDescription ?? "",
    ...input.offerings,
  ]
    .join(" ")
    .toLowerCase();
  const signals = [
    ...input.patternBusinessTypes,
    ...input.patternUseCases,
  ]
    .map((value) => value.toLowerCase().trim())
    .filter(Boolean);
  if (!signals.length) return 70;
  const hits = signals.filter(
    (signal) =>
      haystack.includes(signal) ||
      signal.split(/\s+/).some((part) => part.length > 3 && haystack.includes(part)),
  ).length;
  if (!hits) return 55;
  return Math.min(100, 70 + hits * 10);
}
