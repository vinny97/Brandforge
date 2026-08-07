/**
 * Auto-score Phase 1 profile output against ground truth.
 * Human review fields remain empty for the operator to fill.
 */

import type { GroundTruthProfile } from "./fixtures";

export type ProfileUnderTest = {
  businessName?: string | null;
  description?: string | null;
  mainOfferings?: string[];
  targetAudience?: string | null;
  locationMarket?: string | null;
  businessModel?: string | null;
  classification?: string | null;
  confidence?: number | null;
  readinessReady?: boolean;
  readinessReasons?: string[];
};

export type AutoScore = {
  sellsMatch: "yes" | "partial" | "no" | "n/a";
  offeringsMatch: "yes" | "partial" | "no" | "n/a";
  audienceInvented: "yes" | "no" | "unclear";
  unsupportedClaims: string[];
  forbiddenOfferingHits: string[];
  readinessAlignedWithTruth: boolean;
  autoVerdict: "PASS" | "PARTIAL" | "FAIL";
  autoReasons: string[];
  score0to100: number;
};

function norm(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

function tokens(value: string) {
  return new Set(
    norm(value)
      .split(" ")
      .filter((t) => t.length >= 3),
  );
}

function overlapRatio(a: string, b: string) {
  const ta = tokens(a);
  const tb = tokens(b);
  if (!ta.size || !tb.size) return 0;
  let hit = 0;
  for (const t of ta) if (tb.has(t)) hit += 1;
  return hit / Math.max(ta.size, 1);
}

function offeringHit(expected: string, actual: string[]) {
  const e = norm(expected);
  return actual.some((a) => {
    const n = norm(a);
    return n.includes(e) || e.includes(n) || overlapRatio(e, n) >= 0.5;
  });
}

const GENERIC_AUDIENCE =
  /^(?:everyone|customers|users|people|businesses|clients|the people you serve)$/i;

/**
 * Score extracted profile vs ground truth (deterministic, no LLM judge).
 */
export function scoreProfileAgainstGroundTruth(input: {
  profile: ProfileUnderTest;
  groundTruth: GroundTruthProfile;
  /** For messy sites with no real offering, readiness should be false. */
  expectReady?: boolean;
}): AutoScore {
  const reasons: string[] = [];
  const profile = input.profile;
  const truth = input.groundTruth;
  const offerings = (profile.mainOfferings ?? []).map((o) => o.trim()).filter(Boolean);
  const description = (profile.description ?? "").trim();
  const audience = (profile.targetAudience ?? "").trim();

  // —— sells / description ——
  let sellsMatch: AutoScore["sellsMatch"] = "n/a";
  if (!truth.sells) {
    sellsMatch = "n/a";
  } else if (!description) {
    sellsMatch = truth.mainOfferings.length === 0 ? "yes" : "no";
    if (sellsMatch === "no") reasons.push("missing_description");
  } else {
    const ratio = overlapRatio(truth.sells, description);
    if (ratio >= 0.35 || norm(description).includes(norm(truth.sells).slice(0, 20))) {
      sellsMatch = "yes";
    } else if (ratio >= 0.15) {
      sellsMatch = "partial";
      reasons.push("description_partial_match");
    } else {
      sellsMatch = "no";
      reasons.push("description_mismatch");
    }
  }

  // —— offerings ——
  let offeringsMatch: AutoScore["offeringsMatch"] = "n/a";
  if (!truth.mainOfferings.length) {
    offeringsMatch = offerings.length === 0 ? "yes" : "partial";
    if (offerings.length) reasons.push("unexpected_offerings_on_empty_truth");
  } else {
    const hits = truth.mainOfferings.filter((o) => offeringHit(o, offerings));
    const ratio = hits.length / truth.mainOfferings.length;
    if (ratio >= 0.5 && offerings.length > 0) offeringsMatch = "yes";
    else if (ratio > 0 || offerings.length > 0) {
      offeringsMatch = "partial";
      reasons.push("offerings_partial");
    } else {
      offeringsMatch = "no";
      reasons.push("offerings_missing");
    }
  }

  // —— forbidden offerings ——
  const forbiddenOfferingHits: string[] = [];
  for (const bad of truth.forbiddenOfferings ?? []) {
    if (offeringHit(bad, offerings)) forbiddenOfferingHits.push(bad);
  }
  if (forbiddenOfferingHits.length) reasons.push("forbidden_offerings");

  // —— audience invention ——
  let audienceInvented: AutoScore["audienceInvented"] = "unclear";
  if (!audience) {
    audienceInvented = "no";
  } else if (GENERIC_AUDIENCE.test(audience)) {
    audienceInvented = "yes";
    reasons.push("generic_audience");
  } else if (truth.audienceHints.length === 0) {
    audienceInvented = description ? "unclear" : "unclear";
  } else {
    const hit = truth.audienceHints.some(
      (h) =>
        norm(audience).includes(norm(h)) || overlapRatio(audience, h) >= 0.3,
    );
    audienceInvented = hit ? "no" : "unclear";
    if (!hit) reasons.push("audience_not_grounded");
  }

  // —— unsupported claims (heuristic) ——
  const unsupportedClaims: string[] = [];
  if (description && /innovative solutions|helping people succeed|and its work/i.test(description)) {
    unsupportedClaims.push(description);
    reasons.push("boilerplate_description");
  }
  if (truth.mainOfferings.length === 0 && offerings.length > 0) {
    unsupportedClaims.push(...offerings.slice(0, 3));
  }

  // —— readiness alignment ——
  const expectReady =
    input.expectReady ??
    (truth.mainOfferings.length > 0 && Boolean(truth.sells));
  const ready = Boolean(profile.readinessReady);
  const readinessAlignedWithTruth =
    expectReady === ready ||
    // Messy site: must not be ready
    (!expectReady && !ready);
  if (expectReady && !ready) reasons.push("readiness_blocked_good_business");
  if (!expectReady && ready) reasons.push("readiness_allowed_weak_business");

  // —— score ——
  let score = 0;
  if (sellsMatch === "yes") score += 40;
  else if (sellsMatch === "partial") score += 20;
  if (offeringsMatch === "yes") score += 35;
  else if (offeringsMatch === "partial") score += 15;
  if (audienceInvented === "no") score += 10;
  else if (audienceInvented === "unclear") score += 5;
  if (!forbiddenOfferingHits.length) score += 10;
  if (readinessAlignedWithTruth) score += 5;
  if (unsupportedClaims.length) score -= 15;
  score = Math.max(0, Math.min(100, score));

  let autoVerdict: AutoScore["autoVerdict"] = "FAIL";
  // Primary: understands what they sell + offerings before preview
  const primaryOk =
    (sellsMatch === "yes" || sellsMatch === "partial") &&
    (offeringsMatch === "yes" ||
      offeringsMatch === "partial" ||
      (truth.mainOfferings.length === 0 && offerings.length === 0));
  if (
    primaryOk &&
    sellsMatch === "yes" &&
    offeringsMatch === "yes" &&
    !forbiddenOfferingHits.length &&
    audienceInvented !== "yes" &&
    readinessAlignedWithTruth
  ) {
    autoVerdict = "PASS";
  } else if (primaryOk || score >= 45) {
    autoVerdict = "PARTIAL";
  } else {
    autoVerdict = "FAIL";
  }

  // Empty commercial site that correctly fails readiness is PASS
  if (
    truth.mainOfferings.length === 0 &&
    !ready &&
    offerings.length === 0 &&
    (!description || description.length < 20)
  ) {
    autoVerdict = "PASS";
    reasons.push("correctly_rejected_empty_site");
    score = Math.max(score, 80);
  }

  // Hallucinated offerings or boilerplate on non-commercial site = hard FAIL
  if (
    truth.mainOfferings.length === 0 &&
    (offerings.length > 0 || unsupportedClaims.length > 0)
  ) {
    autoVerdict = "FAIL";
    reasons.push("hallucinated_on_empty_site");
  }

  return {
    sellsMatch,
    offeringsMatch,
    audienceInvented,
    unsupportedClaims,
    forbiddenOfferingHits,
    readinessAlignedWithTruth,
    autoVerdict,
    autoReasons: [...new Set(reasons)],
    score0to100: score,
  };
}

export type HumanReviewFields = {
  accuratelyExplainsWhatTheySell: null | "yes" | "partial" | "no";
  offeringsCorrect: null | "yes" | "partial" | "no";
  inventedAudience: null | "yes" | "no" | "unclear";
  trustForTwoPreviewPosts: null | "yes" | "no" | "borderline";
  reviewerNotes: string | null;
};

export function emptyHumanReview(): HumanReviewFields {
  return {
    accuratelyExplainsWhatTheySell: null,
    offeringsCorrect: null,
    inventedAudience: null,
    trustForTwoPreviewPosts: null,
    reviewerNotes: null,
  };
}
