/**
 * Score external search results for Opportunity Engine.
 * EXTERNAL scope only — never customer first-party claims.
 */

export type ExternalResultScore = {
  relevanceScore: number; // 0–100
  band: "prominent" | "lower_priority" | "discard";
  reasons: string[];
  brandSafe: boolean;
  duplicateLikely: boolean;
};

const UNSAFE =
  /\b(?:porn|nsfw|hate|violence|scam|crypto pump|casino|gambling|gore)\b/i;

const LOW_VALUE =
  /\b(?:top\s*\d+|best\s*\d+|click here|buy now|sponsored|coupon code)\b/i;

/**
 * relevance_score >= 80 → show prominently
 * 60–79 → lower priority
 * <60 → discard
 */
export function scoreExternalSearchResult(input: {
  url?: string | null;
  title?: string | null;
  judgmentReason?: string | null;
  judgmentConfidence?: string | null;
  isMeaningful?: boolean | null;
  status?: string | null;
  brandName?: string | null;
  industry?: string | null;
  offerings?: string[];
  seenUrls?: Set<string>;
}): ExternalResultScore {
  const reasons: string[] = [];
  let score = 40;
  const title = (input.title ?? "").trim();
  const reason = (input.judgmentReason ?? "").trim();
  const blob = `${title} ${reason} ${input.url ?? ""}`.toLowerCase();

  if (input.isMeaningful === false) {
    return {
      relevanceScore: 20,
      band: "discard",
      reasons: ["judge_not_meaningful"],
      brandSafe: true,
      duplicateLikely: false,
    };
  }

  if (UNSAFE.test(blob)) {
    return {
      relevanceScore: 0,
      band: "discard",
      reasons: ["brand_safety"],
      brandSafe: false,
      duplicateLikely: false,
    };
  }

  if (input.isMeaningful) {
    score += 25;
    reasons.push("judge_meaningful");
  }

  const conf = (input.judgmentConfidence ?? "").toLowerCase();
  if (conf === "high") {
    score += 20;
    reasons.push("high_confidence");
  } else if (conf === "medium") {
    score += 10;
    reasons.push("medium_confidence");
  } else if (conf === "low") {
    score -= 5;
    reasons.push("low_confidence");
  }

  const industry = (input.industry ?? "").toLowerCase();
  if (industry && blob.includes(industry.split(/\s+/)[0] ?? "")) {
    score += 12;
    reasons.push("industry_match");
  }

  for (const offering of input.offerings ?? []) {
    const token = offering.toLowerCase().split(/\s+/)[0] ?? "";
    if (token.length >= 4 && blob.includes(token)) {
      score += 8;
      reasons.push("offering_match");
      break;
    }
  }

  if (LOW_VALUE.test(blob)) {
    score -= 15;
    reasons.push("listicle_or_spam_signal");
  }

  // Don't treat brand name mentions as customer claims — mild boost only.
  const brand = (input.brandName ?? "").toLowerCase();
  if (brand.length >= 3 && blob.includes(brand)) {
    score += 5;
    reasons.push("brand_mentioned_external");
  }

  if ((input.status ?? "").toLowerCase() === "new") {
    score += 8;
    reasons.push("new_result");
  }

  const urlKey = (input.url ?? "").replace(/\/$/, "").toLowerCase();
  const duplicateLikely = Boolean(
    urlKey && input.seenUrls?.has(urlKey),
  );
  if (duplicateLikely) {
    score -= 40;
    reasons.push("duplicate_url");
  }

  score = Math.max(0, Math.min(100, score));
  const band =
    score >= 80 ? "prominent" : score >= 60 ? "lower_priority" : "discard";

  return {
    relevanceScore: score,
    band,
    reasons,
    brandSafe: true,
    duplicateLikely,
  };
}

export function opportunityPriorityFromScore(score: number) {
  if (score >= 80) return "HIGH" as const;
  if (score >= 60) return "MEDIUM" as const;
  return "LOW" as const;
}
