/**
 * Industry-agnostic product/service candidate scoring.
 * Prefer empty over wrong: only high-scoring candidates auto-surface.
 */

export type OfferingScoreContext = {
  /** Price on the next line or nearby in markdown. */
  nearPrice?: boolean;
  /** Leaf heading (h4+) under a menu/products section, not a section parent. */
  isLeafItem?: boolean;
  /** Page type hint: product, service, menu, pricing, about… */
  pageType?: string | null;
  /** Appeared on multiple pages. */
  multiPage?: boolean;
  businessName?: string | null;
};

export type OfferingScore = {
  name: string;
  score: number;
  reasons: string[];
  /** True when safe to auto-include (≥ 0.55). */
  accept: boolean;
};

const hardReject =
  /^(?:www\.?|home|homepage|page|cart|menu|nav|login|sign\s*up|contact|about|blog|faq|privacy|terms|cookies?|settings|search|filter|shop\s*now|learn\s*more|get\s*started|read\s*more|subscribe)$/i;

const sectionChrome =
  /^(?:from\s+the\s+|to\s+the\s+|in\s+the\s+|at\s+the\s+|our\s+(?:story|team|mission|values|process|approach|solution|solutions|services|products|range|collection)|what\s+we\s+do|who\s+we\s+are|why\s+(?:us|choose)|welcome\s+to\b|the\s+menu\b|how\s+it\s+works|get\s+in\s+touch|find\s+us|follow\s+us|join\s+us)/i;

const marketingLine =
  /^(?:quality\s+you\s+can\s+trust|built\s+for\s+|designed\s+for\s+|simply\s+the\s+best|made\s+with\s+love|stay\s+hydrated|on\s+the\s+go|life'?s\s+too\s+short)/i;

const contentJunk =
  /\b(?:how to|top\s*\d+|vs\.?|compared to|complete guide|everything you need|testimonial|blog|article)\b/i;

/**
 * Score a candidate offering name. Does not invent names — only ranks evidence.
 */
export function scoreOfferingCandidate(
  rawName: string,
  context: OfferingScoreContext = {},
): OfferingScore {
  const name = rawName.replace(/\s+/g, " ").trim();
  const reasons: string[] = [];
  if (!name || name.length < 2)
    return { name, score: 0, reasons: ["empty"], accept: false };

  if (hardReject.test(name))
    return { name, score: 0, reasons: ["nav_chrome"], accept: false };
  if (sectionChrome.test(name))
    return { name, score: 0, reasons: ["section_chrome"], accept: false };
  if (marketingLine.test(name))
    return { name, score: 0, reasons: ["marketing_line"], accept: false };
  if (contentJunk.test(name))
    return { name, score: 0, reasons: ["content_junk"], accept: false };
  if (/^(?:from|to|in|at|of|on|by|for|with)\s+/i.test(name) && name.split(/\s+/).length <= 5)
    return { name, score: 0, reasons: ["prepositional_chrome"], accept: false };
  if (/^welcome\b/i.test(name))
    return { name, score: 0, reasons: ["welcome_chrome"], accept: false };
  if (name.endsWith("?"))
    return { name, score: 0, reasons: ["question"], accept: false };
  if (name.length > 70)
    return { name, score: 0, reasons: ["too_long"], accept: false };
  if (name.split(/\s+/).length >= 10 && /,|\./.test(name))
    return { name, score: 0, reasons: ["sentence_blurb"], accept: false };

  const brand = (context.businessName ?? "").trim().toLowerCase();
  if (brand && name.toLowerCase() === brand)
    return { name, score: 0, reasons: ["brand_self_ref"], accept: false };
  if (brand && name.toLowerCase().includes(brand) && name.split(/\s+/).length <= 6)
    return { name, score: 0.15, reasons: ["contains_brand_name"], accept: false };

  let score = 0.35;
  reasons.push("base");

  const words = name.split(/\s+/).filter(Boolean);
  if (words.length >= 1 && words.length <= 6) {
    score += 0.12;
    reasons.push("noun_phrase_length");
  }
  if (context.nearPrice) {
    score += 0.28;
    reasons.push("near_price");
  }
  if (context.isLeafItem) {
    score += 0.18;
    reasons.push("leaf_item");
  }
  if (context.multiPage) {
    score += 0.1;
    reasons.push("multi_page");
  }
  const page = (context.pageType ?? "").toLowerCase();
  if (
    /product|service|menu|pricing|collection|shop|feature/.test(page)
  ) {
    score += 0.08;
    reasons.push("commercial_page");
  }
  if (/about|blog|legal|contact|home/.test(page) && !context.nearPrice) {
    score -= 0.12;
    reasons.push("non_commercial_page");
  }

  // Looks like a real SKU / service name more than a slogan.
  if (/^[A-Z0-9]/.test(name) || /\d/.test(name) || /&/.test(name)) {
    score += 0.05;
    reasons.push("name_shape");
  }

  score = Math.max(0, Math.min(1, score));
  return {
    name,
    score,
    reasons,
    accept: score >= 0.55,
  };
}

/** Filter + sort candidates by score (highest first). */
export function rankOfferingCandidates(
  names: string[],
  context: OfferingScoreContext = {},
): OfferingScore[] {
  const seen = new Set<string>();
  const ranked: OfferingScore[] = [];
  for (const raw of names) {
    const scored = scoreOfferingCandidate(raw, context);
    const key = scored.name.toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    ranked.push(scored);
  }
  return ranked.sort((a, b) => b.score - a.score);
}
