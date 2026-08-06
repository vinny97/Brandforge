import "server-only";

export const businessDescriptionFailureCodes = [
  "BUSINESS_DESCRIPTION_BOILERPLATE",
  "BUSINESS_DESCRIPTION_TOO_VAGUE",
  "BUSINESS_DESCRIPTION_UNSUPPORTED",
  "BUSINESS_DESCRIPTION_MISSING_OFFERING",
  "BUSINESS_DESCRIPTION_SYNTHESIS_FAILED",
] as const;

export type BusinessDescriptionFailureCode =
  (typeof businessDescriptionFailureCodes)[number];

const provenance =
  /public information collected|according to (?:the )?(?:website|site)|website (?:provides|says)|(?:crawl|scrap)(?:ed|ing)/i;
const vague =
  /^(?:[\w&'’.-]+\s+){0,5}(?:business|company|brand)(?:\s+profile)?[.!]?$/i;
const malformedDescription =
  /(?:\{=|#{1,6}|\boffering\s+(?:focused|improved|secure)\b)/i;
const sourceBoilerplate =
  /(?:get started|start (?:your )?(?:free )?trial|sign up|log in|learn more|click here|cookie|privacy policy|terms of use|build a complete website|using the assistance|\{=|#{1,6})/i;
const offeringBoilerplate =
  /(?:get started|start (?:your )?(?:free )?trial|sign up|log in|learn more|click here|build a complete website|using the assistance|\{=|#{1,6}|https?:\/\/|see what our customers|read (?:more|our)|subscribe|limited time offer)/i;

/**
 * Blog titles, listicles, CTAs and content-marketing junk common on large DTC sites.
 * These must never become products/services for previews.
 */
const offeringContentJunk =
  /(?:\bvs\.?\b|compared to|top\s*\d+|how to\b|why you need|what happens if|complete guide|everything you need|green card|uscis|blog|article|faq|testimonial|customer stor(?:y|ies)|see what our|get help with|send money to|exchange rate|fee comparison|from the united states to|around the world)/i;

/** Navigation, chrome, and non-product labels that should never become offerings. */
const offeringNavChrome =
  /^(?:home|homepage|page|pages|cart|shopping\s*cart|basket|bag|menu|nav|navigation|footer|header|sidebar|account|my\s*account|profile|login|log\s*in|sign\s*in|sign\s*up|register|search|filter|sort|view|shop|store|checkout|wishlist|favourites|favorites|contact|about|about\s*us|blog|news|faq|help|support|privacy|terms|cookies?|policy|policies|settings|dashboard|admin|back|next|previous|continue|submit|apply|buy\s*now|add\s*to\s*cart|quantity|size|colour|color|shipping|delivery|returns?|gift\s*card|newsletter|subscribe|follow\s*us|share|like|comment|instagram|facebook|tiktok|twitter|linkedin|youtube|whatsapp|email|phone|call\s*us|book\s*now|order\s*now|find\s*us|location|map|hours|opening\s*times)$/i;

/** Bare prices or currency fragments are not product names. */
const barePrice = /^(?:£|\$|€|usd|gbp|eur)?\s*[\d]+(?:[.,]\d{1,2})?\s*(?:£|\$|€)?$/i;

/** Descriptions that still look machine-assembled rather than human. */
const nonHumanSounding =
  /(?:shopping\s*cart|\bpage\b|\bbasket\b|\bcheckout\b|\blog\s*in\b|\bsign\s*up\b|\bcookie\b|\bprivacy\s*policy\b|\bterms\s*of\b|\badd\s*to\s*cart\b|\bwishlist\b)/i;

/** Reject en/em dashes in customer-facing copy (prefer commas or rewrites). */
const hasEmOrEnDash = /[–—]/;

export function normalizeBusinessCopy(value: string) {
  return value
    .replace(/[–—]/g, ", ")
    .replace(/\s*,\s*,+/g, ", ")
    .replace(/\s+/g, " ")
    .replace(/\s+([,.!?])/g, "$1")
    .replace(/^[,;:\s]+|[,;:\s]+$/g, "")
    .trim();
}

export function validateBusinessDescription(input: {
  description: string | null | undefined;
  hasOfferingEvidence: boolean;
}) {
  // Normalize first so en/em dashes become commas rather than killing good copy.
  const description = normalizeBusinessCopy(input.description ?? "");
  if (!description)
    return {
      valid: false,
      code: "BUSINESS_DESCRIPTION_SYNTHESIS_FAILED" as const,
    };
  if (
    provenance.test(description) ||
    malformedDescription.test(description) ||
    nonHumanSounding.test(description) ||
    looksLikeScrapedListing(description)
  )
    return {
      valid: false,
      code: "BUSINESS_DESCRIPTION_BOILERPLATE" as const,
    };
  if (vague.test(description) || description.length < 28)
    return {
      valid: false,
      code: "BUSINESS_DESCRIPTION_TOO_VAGUE" as const,
    };
  if (!input.hasOfferingEvidence)
    return {
      valid: false,
      code: "BUSINESS_DESCRIPTION_MISSING_OFFERING" as const,
    };
  if (!soundsHuman(description))
    return {
      valid: false,
      code: "BUSINESS_DESCRIPTION_BOILERPLATE" as const,
    };
  return { valid: true as const, description: description.slice(0, 500) };
}

/**
 * Prefer real site copy, then a short human sentence from clean offerings.
 * Returns null when we cannot say something that sounds human.
 */
export function deterministicBusinessDescription(input: {
  name: string;
  category?: string | null;
  products: string[];
  services: string[];
  location?: string | null;
  sourceTitle?: string | null;
  sourceDescription?: string | null;
}) {
  const sourceDescription = sourceBusinessDescription(input.sourceDescription);
  if (sourceDescription) return sourceDescription;

  const offerings = meaningfulOfferingCandidates([
    ...input.products,
    ...input.services,
  ]).slice(0, 4);

  if (!offerings.length) {
    const descriptor = sourceTitleDescriptor(input.name, input.sourceTitle);
    if (!descriptor || !input.category?.trim()) return null;
    const [focus, ...locationParts] = descriptor.split(/\s+in\s+/i);
    const focusText = focus.toLowerCase();
    const locationText = locationParts.length
      ? ` in ${locationParts.join(" in ")}`
      : "";
    const sentence = normalizeBusinessCopy(
      `${input.name} is a ${input.category.trim().toLowerCase()} focused on ${focusText}${locationText}.`,
    );
    return soundsHuman(sentence) ? sentence.slice(0, 500) : null;
  }

  // Require at least one clearly product-like name (not just short tokens).
  const hasRealOffering = offerings.some(
    (item) => item.length >= 4 && !/^(?:item|product|service)$/i.test(item),
  );
  if (!hasRealOffering) return null;

  const category = input.category?.trim().toLowerCase();
  const location = input.location?.trim();
  const list = formatOfferingList(offerings);
  let sentence: string;
  if (category && location) {
    sentence = `${input.name} is a ${category} in ${location}, known for ${list}.`;
  } else if (category) {
    sentence = `${input.name} is a ${category} known for ${list}.`;
  } else if (location) {
    sentence = `${input.name} in ${location} is known for ${list}.`;
  } else {
    sentence = `${input.name} is known for ${list}.`;
  }

  sentence = normalizeBusinessCopy(sentence).slice(0, 500);
  return soundsHuman(sentence) ? sentence : null;
}

export function sourceBusinessDescription(value?: string | null) {
  const description = normalizeBusinessCopy(value ?? "");
  if (!description || description.length < 35) return null;

  const firstSentence = description.match(/^(.{35,500}?[.!?])(?:[,;]?\s|$)/)?.[1];
  let candidate = normalizeBusinessCopy(
    (firstSentence ?? description).slice(0, 500),
  );
  if (sourceBoilerplate.test(candidate) || nonHumanSounding.test(candidate))
    return null;
  if (hasEmOrEnDash.test(value ?? "")) {
    candidate = normalizeBusinessCopy(candidate);
  }
  if (!/[.!?]$/.test(candidate)) candidate = `${candidate}.`;
  return soundsHuman(candidate) ? candidate : null;
}

export function meaningfulOfferingCandidates(values: string[]) {
  return [
    ...new Set(
      values
        .map((item) => normalizeBusinessCopy(item))
        .filter(
          (item) =>
            item.length >= 3 &&
            item.length <= 70 &&
            !item.endsWith("?") &&
            !offeringBoilerplate.test(item) &&
            !offeringContentJunk.test(item) &&
            !offeringNavChrome.test(item) &&
            !barePrice.test(item) &&
            !hasEmOrEnDash.test(item) &&
            !/\s[-–—]\s/.test(item) &&
            !/^(?:improved|secure|focused)\b/i.test(item) &&
            !/^(?:creatively|easily|quickly|simple|everything|more)$/i.test(
              item,
            ) &&
            // Sentence-length marketing blurbs are not product names.
            !(item.split(/\s+/).length >= 10 && /,|\./.test(item)) &&
            // Reject multi-word chrome like "Shopping Cart" even if regex word boundaries fail
            !isMostlyUiWords(item),
        ),
    ),
  ];
}

const FALLBACK_PROFILE_PHRASE =
  /\b(and its work|the people you serve|your business here|coming soon|lorem ipsum|todo)\b/i;

/**
 * Brand facts must be strong enough before we queue free onboarding preview posts.
 * Empty description + no real offerings produces generic “and its work” placeholders.
 *
 * Hard requirements for free-preview generation:
 * - meaningful business description (not fallback/empty)
 * - at least one valid offering OR a clear product/service category
 * - usable audience or customer problem (not generic)
 * - no residual fallback phrases in the profile blob
 */
export function isBrandReadyForContentPreview(input: {
  name?: string | null;
  shortDescription?: string | null;
  targetAudience?: string | null;
  industry?: string | null;
  businessType?: string | null;
  offerings?: string[];
}): { ready: boolean; reasons: string[] } {
  const reasons: string[] = [];
  const name = (input.name ?? "").trim();
  if (name.length < 2) reasons.push("missing_business_name");

  const offerings = meaningfulOfferingCandidates(input.offerings ?? []);
  const hasOfferingEvidence = offerings.length > 0;
  const hasCategory = Boolean(
    input.industry?.trim() || input.businessType?.trim(),
  );
  const descriptionRaw = (input.shortDescription ?? "").trim();
  const descriptionCheck = validateBusinessDescription({
    description: descriptionRaw,
    hasOfferingEvidence: hasOfferingEvidence || hasCategory,
  });
  if (!descriptionCheck.valid) reasons.push("weak_or_missing_description");

  if (!hasOfferingEvidence && !hasCategory)
    reasons.push("missing_offerings_and_industry");

  // Sentence-like “offerings” that are just marketing blurbs are not products.
  if (
    !hasOfferingEvidence &&
    (input.offerings ?? []).some(
      (item) =>
        item.trim().split(/\s+/).length >= 10 ||
        /,\s|\.\s/.test(item) ||
        FALLBACK_PROFILE_PHRASE.test(item),
    )
  ) {
    reasons.push("vague_or_sentence_like_offering");
  }

  const audience = (input.targetAudience ?? "").trim();
  const audienceMissing = audience.length < 4;
  const audienceGeneric =
    !audienceMissing &&
    /^(?:the people you serve|customers|users|everyone|people|businesses|clients)$/i.test(
      audience,
    );
  if (audienceMissing) reasons.push("missing_audience");
  if (audienceGeneric) reasons.push("generic_audience");

  const profileBlob = [
    name,
    descriptionRaw,
    audience,
    input.industry,
    input.businessType,
    ...offerings,
  ]
    .filter(Boolean)
    .join(" ");
  if (FALLBACK_PROFILE_PHRASE.test(profileBlob))
    reasons.push("fallback_profile_phrases");
  if (/\band its work\b/i.test(descriptionRaw))
    reasons.push("fallback_description_phrase");

  // Free previews need a real description — name + vague benefit is not enough.
  if (!descriptionCheck.valid) {
    return { ready: false, reasons: [...new Set(reasons)] };
  }

  // Need at least one offering or a clear category for creative angles.
  if (!hasOfferingEvidence && !hasCategory) {
    return { ready: false, reasons: [...new Set(reasons)] };
  }

  // Audience must be present and non-generic so angles are not seed placeholders.
  if (audienceMissing || audienceGeneric) {
    return { ready: false, reasons: [...new Set(reasons)] };
  }

  if (reasons.includes("fallback_profile_phrases")) {
    return { ready: false, reasons: [...new Set(reasons)] };
  }

  return { ready: true, reasons: [] };
}

function formatOfferingList(offerings: string[]) {
  if (offerings.length === 1) return offerings[0].toLowerCase();
  if (offerings.length === 2)
    return `${offerings[0].toLowerCase()} and ${offerings[1].toLowerCase()}`;
  const head = offerings
    .slice(0, -1)
    .map((item) => item.toLowerCase())
    .join(", ");
  return `${head}, and ${offerings[offerings.length - 1].toLowerCase()}`;
}

function looksLikeScrapedListing(description: string) {
  // Classic bad template: "X is a Y business offering A, B, C" with chrome items
  if (
    /\bis a\b.+\bbusiness offering\b/i.test(description) &&
    nonHumanSounding.test(description)
  )
    return true;

  // Long comma lists of short UI-ish tokens
  const afterOffering = description.match(/\boffering\s+(.+)$/i)?.[1];
  if (afterOffering) {
    const parts = afterOffering
      .replace(/[.!?]+$/, "")
      .split(/\s*,\s*/)
      .map((part) => part.trim())
      .filter(Boolean);
    if (parts.length >= 2) {
      const junk = parts.filter(
        (part) =>
          offeringNavChrome.test(part) ||
          barePrice.test(part) ||
          isMostlyUiWords(part),
      );
      if (junk.length >= 1) return true;
    }
  }
  return false;
}

function soundsHuman(description: string) {
  const text = description.trim();
  if (text.length < 28 || text.length > 500) return false;
  if (hasEmOrEnDash.test(text)) return false;
  if (nonHumanSounding.test(text)) return false;
  if (looksLikeScrapedListing(text)) return false;
  // Prefer sentences with a verb or natural "known for / helps / serves" shape
  const hasVerbShape =
    /\b(?:is|are|helps|help|offers|offer|serves|serve|makes|make|creates|create|provides|provide|speciali[sz]es|known for|focused on)\b/i.test(
      text,
    );
  if (!hasVerbShape) return false;
  // Avoid all-caps noise and dense symbol soup
  if (/[{}<>#=]/.test(text)) return false;
  const words = text.split(/\s+/);
  if (words.length < 5) return false;
  return true;
}

function isMostlyUiWords(item: string) {
  const tokens = item.toLowerCase().split(/\s+/).filter(Boolean);
  if (!tokens.length) return true;
  const ui = new Set([
    "shopping",
    "cart",
    "page",
    "pages",
    "home",
    "menu",
    "nav",
    "login",
    "sign",
    "up",
    "in",
    "account",
    "checkout",
    "basket",
    "wishlist",
    "search",
    "filter",
    "cookie",
    "privacy",
    "terms",
    "policy",
    "footer",
    "header",
  ]);
  const hits = tokens.filter((token) => ui.has(token)).length;
  return hits >= Math.ceil(tokens.length * 0.6);
}

function sourceTitleDescriptor(name: string, sourceTitle?: string | null) {
  const title = sourceTitle?.replace(/\s+/g, " ").trim();
  if (!title) return null;
  const normalizedName = name.trim().toLowerCase();
  const parts = title
    .split(/\s*[|–—]\s*/)
    .map((part) => part.trim())
    .filter(Boolean);
  const candidate =
    parts.find((part) => !part.toLowerCase().includes(normalizedName)) ??
    title.replace(
      new RegExp(`^${escapeRegExp(name)}\\s*[:|–—-]?\\s*`, "i"),
      "",
    );
  if (
    candidate.length < 8 ||
    candidate.length > 180 ||
    /^(?:home|homepage|official (?:site|website)|welcome)$/i.test(candidate)
  )
    return null;
  return normalizeBusinessCopy(candidate.replace(/[.!?]+$/, ""));
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
