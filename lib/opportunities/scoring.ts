import { createHash } from "node:crypto";
import type { BusinessClassification } from "@/lib/content-intelligence/types";
import { businessModelFit } from "./business-model-fit";
import type {
  CandidateOpportunity,
  OpportunityPriority,
  OpportunityReason,
  ScoredOpportunity,
} from "./types";

const DAY = 86_400_000;

export function priorityForScore(score: number): OpportunityPriority {
  if (score >= 70) return "HIGH";
  if (score >= 40) return "MEDIUM";
  return "LOW";
}

function reason(
  code: string,
  label: string,
  points: number,
  source: string,
  evidence: Record<string, unknown> = {},
): OpportunityReason {
  return { code, label, points, source, evidence };
}

export function opportunityFingerprint(candidate: CandidateOpportunity) {
  const window = (candidate.startsAt ?? candidate.expiresAt)
    .toISOString()
    .slice(0, 10);
  const material = [
    candidate.brandId,
    candidate.sourceId,
    [...new Set(candidate.subjects)].sort().join("|"),
    [...new Set(candidate.mergeKeys)].sort().join("|"),
    window,
  ].join(":");
  return createHash("sha256").update(material).digest("hex");
}

export class OpportunityScoringService {
  score(
    candidate: CandidateOpportunity,
    now = new Date(),
    classification?: Pick<
      BusinessClassification,
      "businessModel" | "businessModelConfidence" | "customerConfirmed"
    > | null,
  ): ScoredOpportunity {
    const reasons = [...(candidate.reasons ?? [])];
    const add = (
      matched: boolean | undefined,
      code: string,
      label: string,
      points: number,
      evidence: Record<string, unknown> = {},
    ) => {
      if (matched)
        reasons.push(reason(code, label, points, candidate.source, evidence));
    };
    add(
      candidate.matches.businessCategory,
      "BUSINESS_CATEGORY",
      "Relevant to this type of business",
      30,
      { category: candidate.category },
    );
    add(
      candidate.matches.businessGoal,
      "BUSINESS_GOAL",
      "Supports a priority business goal",
      25,
    );
    add(
      candidate.matches.contextPreference,
      "CONTEXT_PREFERENCE",
      "Matches an enabled context preference",
      20,
    );
    add(
      candidate.matches.websiteOffering,
      "WEBSITE_OFFERING",
      "Matches an approved website product or service",
      20,
      {
        products: candidate.products ?? [],
        services: candidate.services ?? [],
      },
    );
    const startsAt = candidate.startsAt?.getTime();
    const distance =
      startsAt === undefined
        ? Number.POSITIVE_INFINITY
        : startsAt - now.getTime();
    const activeNow =
      startsAt !== undefined &&
      startsAt <= now.getTime() &&
      candidate.expiresAt.getTime() > now.getTime();
    if (activeNow || (distance >= 0 && distance <= DAY))
      reasons.push(
        reason(
          "WITHIN_24_HOURS",
          "Happening within 24 hours",
          20,
          candidate.source,
          {
            startsAt: candidate.startsAt?.toISOString(),
          },
        ),
      );
    else if (distance > DAY && distance <= 7 * DAY)
      reasons.push(
        reason(
          "THIS_WEEK",
          "Happening within the next seven days",
          10,
          candidate.source,
          {
            startsAt: candidate.startsAt?.toISOString(),
          },
        ),
      );
    add(
      candidate.matches.seasonalProduct,
      "SEASONAL_PRODUCT",
      "An active seasonal product is available",
      15,
      { products: candidate.products ?? [] },
    );
    add(
      candidate.matches.campaign,
      "ACTIVE_CAMPAIGN",
      "Supports an active campaign",
      25,
    );
    const modelFit = businessModelFit({
      category: candidate.category,
      classification,
    });
    if (modelFit)
      reasons.push(
        reason(
          "BUSINESS_MODEL_FIT",
          "Especially relevant to this business model",
          modelFit.points,
          "BUSINESS_CLASSIFICATION",
          modelFit.evidence,
        ),
      );
    if (candidate.confidence >= 0.8)
      reasons.push(
        reason(
          "HIGH_CONFIDENCE",
          "Supported by high-confidence evidence",
          10,
          candidate.source,
          {
            confidence: candidate.confidence,
          },
        ),
      );
    const strongest = [
      ...new Map(
        reasons
          .sort((a, b) => b.points - a.points)
          .map((item) => [item.code, item]),
      ).values(),
    ];
    const score = Math.min(
      100,
      strongest.reduce((sum, item) => sum + item.points, 0),
    );
    return {
      ...candidate,
      score,
      priority: priorityForScore(score),
      reasons: strongest,
      fingerprint: opportunityFingerprint(candidate),
      sourceIds: [candidate.sourceId],
    };
  }

  rank(
    candidates: CandidateOpportunity[],
    now = new Date(),
    classification?: Pick<
      BusinessClassification,
      "businessModel" | "businessModelConfidence" | "customerConfirmed"
    > | null,
  ) {
    return candidates
      .map((candidate) => this.score(candidate, now, classification))
      .sort(
        (a, b) =>
          b.score - a.score ||
          b.confidence - a.confidence ||
          a.expiresAt.getTime() - b.expiresAt.getTime() ||
          a.title.localeCompare(b.title),
      );
  }
}
