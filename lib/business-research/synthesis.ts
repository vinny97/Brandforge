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
/** Generic marketing fluff that must never become the brand description. */
const genericMarketingFluff =
  /^(?:helping people succeed|a business providing innovative solutions|innovative solutions for (?:modern )?businesses|we help businesses grow|your partner in success|quality you can trust|empowering (?:people|businesses|teams)|making a difference)[.!]?$/i;
const weakDescriptionShape =
  /\b(?:and its work|the people you serve|helping people succeed|providing innovative solutions|your one[- ]stop shop for all your needs)\b/i;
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
  /(?:\bvs\.?\b|compared to|top\s*\d+|how to\b|why you need|what happens if|complete guide|everything you need|green card|uscis|blog|article|faq|testimonial|customer stor(?:y|ies)|see what our|what (?:our |the )?(?:customers|guests|clients|diners|visitors|people) say|hear from our|recognition\s*(?:&|and)?\s*awards?|awards?\s*(?:&|and)\s*recognition|\bour awards?\b|reserve (?:a |your )?table(?:\s+today|\s+now)?|book (?:a |your )?(?:table|appointment|now|today)|make a reservation|get help with|send money to|exchange rate|fee comparison|from the united states to|around the world|\bas seen in\b|\bif you like this\b|\byou.?ll also love\b|\bover\s+[\d,]+\s+reviews?\b|\b\d[\d,]*\+?\s+reviews?\b|nutritional\s+info|ingredients?\b|what.?s in your|megamenu|undefined items?|is blocked|i['’]?m a product|i-m-a-product|sample product|example product|price\s*[£$€]|(?:festive|christmas|holiday|bank\s+holiday|seasonal|temporary|temp)\s+(?:closure|closed|hours|opening\s+times|notice|announcement)|\bclosure\s+notice\b|\bopening\s+(?:hours|times)\s+notice\b|\bclosed\s+(?:on|for|dec|jan|christmas|boxing\s+day|new\s+year)|\bimportant\s+notice\b|\bservice\s+update\b|\bprivacy\s+notice\b|\bcookie\s+notice\b|\bprice\s+increase\b|\bmissed\s+appointments?\b|\bcancellation\s+(?:fee|policy|notice)\b|\bswitched\s+our\s+till\b|[\[\]\\])/i;

/** Navigation, chrome, and non-product labels that should never become offerings. */
const offeringNavChrome =
  /^(?:home|homepage|page|pages|cart|shopping\s*cart|basket|bag|menu|nav|navigation|footer|header|sidebar|account|my\s*account|profile|login|log\s*in|sign\s*in|sign\s*up|register|search|filter|sort|view|shop|store|checkout|wishlist|favourites|favorites|contact|about|about\s*us|blog|news|faq|help|support|privacy|terms|cookies?|policy|policies|settings|dashboard|admin|back|next|previous|continue|submit|apply|buy\s*now|add\s*to\s*cart|quantity|size|colour|color|shipping|delivery|returns?|gift\s*card|newsletter|subscribe|follow\s*us|share|like|comment|instagram|facebook|tiktok|twitter|linkedin|youtube|whatsapp|email|phone|call\s*us|book\s*now|order\s*now|find\s*us|location|map|hours|opening\s*(?:times|hours)|www|http|https|com|net|org|ingredients?|nutritional\s+info|reviews?|as\s+seen\s+in|awards?|recognition|reservations?|all\s+products?|shop\s+all|view\s+all|all\s+items?|featured\s+products?)$/i;

/** URL / host fragments that scrape in as fake products (e.g. "www"). */
const offeringUrlJunk =
  /^(?:www\.?|https?:|https?|ftp|\.com|\.co\.uk|\.net|\.org|localhost)(?:\/.*)?$/i;

/**
 * Marketing slogans / benefit lines — not SKUs or service names.
 * e.g. "Stay Hydrated", "On The Go", "Mouth watering flavours"
 */
const offeringSloganJunk =
  /^(?:stay\s+hydrated(?:[,!]?\s+.*)?|on\s+the\s+go|mouth[- ]?watering(?:\s+flavou?rs?)?|taste\s+the\s+difference|made\s+with\s+love|quality\s+you\s+can\s+trust|simply\s+the\s+best|live\s+your\s+best|feel\s+good|look\s+good|be\s+yourself|just\s+do\s+it|think\s+different|impossible\s+is\s+nothing|good\s+vibes|no\s+worries|hassle[- ]free|stress[- ]free|worry[- ]free|sugar[- ]free\s+fun)$/i;

/** Bare prices or currency fragments are not product names. */
const barePrice =
  /^(?:£|\$|€|usd|gbp|eur)?\s*[\d]+(?:[.,]\d{1,2})?\s*(?:£|\$|€)?$/i;

/**
 * Section headings / page chrome scraped as fake products.
 * e.g. "from the café", "from the kitchen", "welcome to hide & seek café bar"
 */
const offeringSectionChrome =
  /^(?:from\s+the\s+|to\s+the\s+|in\s+the\s+|at\s+the\s+|of\s+the\s+|on\s+the\s+|by\s+the\s+|for\s+the\s+|with\s+the\s+|our\s+|your\s+|the\s+)/i;

const offeringWelcomeChrome =
  /^(?:welcome\s+to\b|meet\s+(?:the|us|our)\b|about\s+us\b|our\s+story\b|get\s+in\s+touch\b|find\s+us\b|visit\s+us\b|follow\s+us\b|join\s+us\b|reserve\s+(?:a|your)\s+table\b|book\s+(?:a|your)\s+(?:table|now|today)\b|what\s+our\s+(?:customers|guests|clients)\s+say\b|see\s+(?:more|all|menu)\b|view\s+(?:more|all|menu)\b|explore\s+(?:more|our|the)\b|discover\s+(?:more|our|the)\b)/i;

/** Descriptions that still look machine-assembled rather than human. */
const nonHumanSounding =
  /(?:shopping\s*cart|\bpage\b|\bbasket\b|\bcheckout\b|\blog\s*in\b|\bsign\s*up\b|\bcookie\b|\bprivacy\s*policy\b|\bterms\s*of\b|\badd\s*to\s*cart\b|\bwishlist\b|known for from\b|known for to\b|known for welcome\b|known for our\b|known for the\b|focused on from\b)/i;

/** Reject en/em dashes in customer-facing copy (prefer commas or rewrites). */
const hasEmOrEnDash = /[–—]/;

/**
 * Cleans accidental website-builder draft suffixes from extracted business names
 * (e.g. "CANAL STREET COFFEE MK (Copy)" → "CANAL STREET COFFEE MK").
 */
export function sanitizeExtractedBusinessName(
  raw: string | null | undefined,
): string | null {
  if (!raw) return null;
  const cleaned = raw
    .replace(/\s*\((?:copy|draft|old|test|new\s+site|v\d+)\)\s*$/i, "")
    .replace(/\s*[-–—|]\s*(?:copy|draft|home(?:page)?)\s*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || null;
}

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
  /** Customer-confirmed descriptions can be concise (e.g. "Marketing on auto-pilot"). */
  allowConciseDescription?: boolean;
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
    looksLikeScrapedListing(description) ||
    isSelfReferentialDescription(description) ||
    genericMarketingFluff.test(description) ||
    weakDescriptionShape.test(description)
  )
    return {
      valid: false,
      code: "BUSINESS_DESCRIPTION_BOILERPLATE" as const,
    };
  const minLength = input.allowConciseDescription ? 12 : 28;
  const wordCount = description.split(/\s+/).filter(Boolean).length;
  if (
    vague.test(description) ||
    description.length < minLength ||
    (input.allowConciseDescription && wordCount < 2)
  )
    return {
      valid: false,
      code: "BUSINESS_DESCRIPTION_TOO_VAGUE" as const,
    };
  if (!input.hasOfferingEvidence)
    return {
      valid: false,
      code: "BUSINESS_DESCRIPTION_MISSING_OFFERING" as const,
    };
  if (input.allowConciseDescription) {
    if (/[{}<>#=]/.test(description))
      return {
        valid: false,
        code: "BUSINESS_DESCRIPTION_BOILERPLATE" as const,
      };
  } else if (!soundsHuman(description)) {
    return {
      valid: false,
      code: "BUSINESS_DESCRIPTION_BOILERPLATE" as const,
    };
  }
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
  const rawLocation = input.location?.trim();
  const location = rawLocation ? conciseLocationForSentence(rawLocation) : undefined;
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

/**
 * Turns a verbose postal address ("12th Street, 15 Savoy Crescent, Theatre
 * District, Milton Keynes MK9 3PU") into a natural city/area name ("Milton
 * Keynes") for one-sentence business descriptions.
 */
function conciseLocationForSentence(location: string): string {
  const parts = location
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length <= 1) return location;
  // Take the last non-country segment and strip trailing UK/US postcodes
  const last = parts[parts.length - 1]
    .replace(/\b(?:UK|United Kingdom|England|Scotland|Wales|USA|United States)\b$/i, "")
    .trim();
  const candidate = last || parts[parts.length - 2] || location;
  const withoutPostcode = candidate
    .replace(/\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}\b/gi, "")
    .replace(/\b\d{5}(?:-\d{4})?\b/g, "")
    .trim();
  return withoutPostcode.length >= 2 ? withoutPostcode : location;
}

export function sourceBusinessDescription(value?: string | null) {
  const description = normalizeBusinessCopy(value ?? "");
  if (!description || description.length < 35) return null;

  const firstSentence = description.match(
    /^(.{35,500}?[.!?])(?:[,;]?\s|$)/,
  )?.[1];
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
            !offeringUrlJunk.test(item) &&
            !offeringSloganJunk.test(item) &&
            !barePrice.test(item) &&
            !hasEmOrEnDash.test(item) &&
            !/\s[-–—]\s/.test(item) &&
            !/^(?:improved|secure|focused)\b/i.test(item) &&
            !/^(?:creatively|easily|quickly|simple|everything|more|www)$/i.test(
              item,
            ) &&
            // Host / path fragments and browser/security chrome.
            !/\.(?:com|co\.uk|net|org|io|app)\b/i.test(item) &&
            !/^www\./i.test(item) &&
            !/\bis blocked\b/i.test(item) &&
            !/\bundefined\b/i.test(item) &&
            // Section headers / page chrome ("from the café", "welcome to …").
            !looksLikeSectionChrome(item) &&
            // Pure benefit taglines with no product noun signal.
            !looksLikeBenefitSlogan(item) &&
            // Sentence-length marketing blurbs are not product names.
            !(item.split(/\s+/).length >= 10 && /,|\./.test(item)) &&
            // Reject multi-word chrome like "Shopping Cart" even if regex word boundaries fail
            !isMostlyUiWords(item),
        ),
    ),
  ];
}

/**
 * Section labels and greeting chrome that scrape as fake menu items.
 * "from the café", "from the kitchen", "welcome to hide & seek café bar"
 */
function looksLikeSectionChrome(item: string) {
  const text = item.trim();
  if (!text) return true;
  // Prepositional section heads: "from the kitchen", "in the bar"
  if (offeringSectionChrome.test(text) && text.split(/\s+/).length <= 6)
    return true;
  // Greetings / about CTAs
  if (offeringWelcomeChrome.test(text)) return true;
  // Entire offering is just a preposition phrase with no product noun.
  if (
    /^(?:from|to|in|at|of|on|by|for|with)\s+/i.test(text) &&
    text.split(/\s+/).length <= 5
  )
    return true;
  // Brand self-reference as an "offering"
  if (/^welcome\b/i.test(text)) return true;
  return false;
}

/** Benefit lines masquerading as products (common on beverage / lifestyle sites). */
function looksLikeBenefitSlogan(item: string) {
  const words = item.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length < 2 || words.length > 5) return false;
  const benefitWords = new Set([
    "stay",
    "keep",
    "feel",
    "live",
    "go",
    "hydrated",
    "fresh",
    "natural",
    "organic",
    "healthy",
    "happy",
    "better",
    "best",
    "great",
    "amazing",
    "delicious",
    "mouth",
    "watering",
    "flavours",
    "flavors",
    "taste",
    "tasty",
    "refreshing",
    "energy",
    "power",
    "love",
    "joy",
    "fun",
    "easy",
    "simple",
    "free",
    "fast",
    "quick",
  ]);
  const hits = words.filter((word) => benefitWords.has(word)).length;
  // "Stay Hydrated", "On The Go", "Mouth watering flavours"
  if (hits >= Math.ceil(words.length * 0.6)) return true;
  if (/^(?:on|off|in|at)\s+the\s+/i.test(item) && words.length <= 4)
    return true;
  return false;
}

/**
 * Propose short audience tags from site text + category/offering context.
 * Prefer evidence phrases; fall back to deterministic industry tags.
 */
export function proposeAudienceCandidates(input: {
  sourceTexts?: string[];
  category?: string | null;
  products?: string[];
  services?: string[];
  location?: string | null;
  name?: string | null;
}): string[] {
  const texts = (input.sourceTexts ?? [])
    .map((text) => text.replace(/\s+/g, " ").trim())
    .filter((text) => text.length > 20);
  const blob = texts.join(" ").slice(0, 40_000);
  const extracted: string[] = [];

  for (const match of blob.matchAll(
    /\b(?:for|built for|designed for|made for|ideal for|perfect for|helps|serving)\s+([A-Za-z][A-Za-z0-9 ,&'/-]{5,90})/gi,
  )) {
    const value = cleanAudienceTag(match[1] ?? "");
    if (value) extracted.push(value);
  }

  for (const match of blob.matchAll(
    /\b(?:who\s+(?:want|need|are|love)|customers?\s+who)\s+([A-Za-z][A-Za-z0-9 ,&'/-]{5,90})/gi,
  )) {
    const value = cleanAudienceTag(match[1] ?? "");
    if (value) extracted.push(value);
  }

  const fromCategory = audienceFromCategory({
    category: input.category,
    products: input.products ?? [],
    services: input.services ?? [],
    location: input.location,
  });

  const unique = [
    ...new Set(
      [...extracted, ...fromCategory]
        .map(cleanAudienceTag)
        .filter((item): item is string => Boolean(item)),
    ),
  ];
  return unique.slice(0, 8);
}

function cleanAudienceTag(value: string) {
  const cleaned = normalizeBusinessCopy(value)
    .replace(/[.!?]+$/g, "")
    .replace(/^(?:the|our|your)\s+/i, "")
    .trim();
  if (cleaned.length < 4 || cleaned.length > 80) return null;
  if (/^(?:everyone|anybody|people|customers|users|businesses)$/i.test(cleaned))
    return null;
  if (offeringUrlJunk.test(cleaned) || offeringNavChrome.test(cleaned))
    return null;
  // Product lists scraped as "for brunch, cocktails, and private hire"
  if (/,/.test(cleaned) && /\band\b/i.test(cleaned)) return null;
  if (looksLikeSectionChrome(cleaned)) return null;
  // Truncate trailing clause noise
  const cut = cleaned.split(/\s+and\s+(?:more|beyond)\b/i)[0] ?? cleaned;
  return cut.slice(0, 80);
}

function audienceFromCategory(input: {
  category?: string | null;
  products: string[];
  services: string[];
  location?: string | null;
}) {
  const category = (input.category ?? "").toLowerCase();
  const offeringBlob = [...input.products, ...input.services]
    .join(" ")
    .toLowerCase();
  const location = input.location?.trim();
  const tags: string[] = [];
  const isDrink =
    /(?:beverage|drink|hydration|juice|smoothie|water|soda|energy)/i.test(
      category,
    ) ||
    /(?:drink|hydration|juice|smoothie|water|flavour|flavor)/i.test(
      offeringBlob,
    );
  if (isDrink) {
    tags.push("People who want convenient flavoured drinks");
    tags.push("On-the-go customers");
    tags.push("Health-conscious shoppers");
  } else if (/(?:food|cafe|coffee|restaurant|dessert|bakery)/i.test(category)) {
    tags.push("Local food lovers");
    tags.push("People looking for a quick treat");
  } else if (/(?:saas|software|platform)/i.test(category)) {
    tags.push("Teams that need a clearer workflow");
  } else if (/(?:local|plumb|electric|clean|repair|service)/i.test(category)) {
    tags.push(
      location
        ? `Local customers in ${location}`
        : "Local homeowners needing reliable help",
    );
  } else if (/(?:beauty|salon|wellness|spa)/i.test(category)) {
    tags.push("Clients looking for personal care and results");
  } else if (/(?:retail|ecommerce|shop)/i.test(category)) {
    tags.push("Online shoppers");
  } else if (category) {
    tags.push(`Customers interested in ${category}`);
  }
  if (location && !tags.some((tag) => tag.includes(location))) {
    tags.push(`People near ${location}`);
  }
  return tags;
}

/** Serialize multi-select audience tags for storage on brands.target_audience. */
export function serializeAudienceTags(tags: string[]) {
  return [
    ...new Set(
      tags
        .map((tag) => cleanAudienceTag(tag) ?? normalizeBusinessCopy(tag))
        .filter((tag) => tag.length >= 4),
    ),
  ]
    .slice(0, 12)
    .join(" | ");
}

export function parseAudienceTags(value?: string | null) {
  if (!value?.trim()) return [];
  return [
    ...new Set(
      value
        .split(/\s*\|\s*|\n+/)
        .map((tag) => cleanAudienceTag(tag) ?? normalizeBusinessCopy(tag))
        .filter((tag) => tag.length >= 4),
    ),
  ].slice(0, 12);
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
  allowConciseDescription?: boolean;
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
    allowConciseDescription: input.allowConciseDescription,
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
    /^(?:the people you serve|people you serve|customers|users|everyone|people|businesses|clients|our customers|your customers)$/i.test(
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

  // Broken "known for from the café, from the kitchen…" assemblies
  if (
    /\bknown for\s+(?:from|to|in|at|of|on|by|for|with|welcome|our|the|your)\b/i.test(
      description,
    )
  )
    return true;

  // Long comma lists of short UI-ish / section-chrome tokens after known for / offering
  const afterList = description.match(/\b(?:offering|known for)\s+(.+)$/i)?.[1];
  if (afterList) {
    const parts = afterList
      .replace(/[.!?]+$/, "")
      .split(/\s*,\s*|\s+and\s+/i)
      .map((part) => part.trim())
      .filter(Boolean);
    if (parts.length >= 2) {
      const junk = parts.filter(
        (part) =>
          offeringNavChrome.test(part) ||
          barePrice.test(part) ||
          isMostlyUiWords(part) ||
          looksLikeSectionChrome(part),
      );
      if (junk.length >= 1) return true;
    }
  }
  return false;
}

/**
 * Reject a common crawl/model failure such as
 * "Treat Street is a restaurant focused on Treat Street." The second half
 * says nothing about what the business actually offers.
 */
function isSelfReferentialDescription(description: string) {
  const match = description.match(
    /^(.+?)\s+is an?\s+.+?\s+(?:focused on|speciali[sz]ing in)\s+(.+?)[.!?]?$/i,
  );
  if (!match) return false;
  const subject = normalizeBusinessCopy(match[1]).toLowerCase();
  const focus = normalizeBusinessCopy(match[2]).toLowerCase();
  return Boolean(subject && focus && subject === focus);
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
  // Reject ungrammatical "known for <preposition>…" assemblies even if regex missed
  if (/\bknown for\s+(?:from|to|in|at|of|on|by|for|with|welcome)\b/i.test(text))
    return false;
  // Incomplete: "…is a coffee shop known in Milton Keynes" (missing "for …")
  if (/\bknown in\b/i.test(text) && !/\bknown for\b/i.test(text)) return false;
  // Trailing location without substance: ends with "known in X" / "known for" alone
  if (
    /\bknown\s+(?:in|for)\s*[A-Z][A-Za-z .'-]{0,40}\.?$/i.test(text) &&
    !/\bknown for\s+\w.{8,}/i.test(text)
  )
    return false;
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
  const normalizedCandidate = normalizeBusinessCopy(
    candidate.replace(/[.!?]+$/, ""),
  );
  if (
    candidate.length < 8 ||
    candidate.length > 180 ||
    /^(?:home|homepage|official (?:site|website)|welcome)$/i.test(candidate) ||
    normalizedCandidate.toLowerCase() === normalizedName
  )
    return null;
  return normalizedCandidate;
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
