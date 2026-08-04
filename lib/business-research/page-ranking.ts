/**
 * Business-type-aware same-domain page discovery and ranking for website scans.
 * Used by Firecrawl (and tests) so deep scans prioritise high-value pages.
 */

export type WebsitePageType =
  | "HOME"
  | "PRODUCT"
  | "SERVICE"
  | "FEATURE"
  | "PRICING"
  | "ABOUT"
  | "FAQ"
  | "TESTIMONIAL"
  | "CASE_STUDY"
  | "USE_CASE"
  | "LOCATION"
  | "GALLERY"
  | "CONTACT"
  | "BLOG"
  | "LEGAL"
  | "ACCOUNT"
  | "UNKNOWN";

export type BusinessTypeHint =
  | "saas"
  | "ecommerce"
  | "local_service"
  | "beauty"
  | "hospitality"
  | "agency"
  | "general";

export type WebsitePageCandidate = {
  url: string;
  canonicalUrl?: string;
  title?: string | null;
  path: string;
  detectedPageType: WebsitePageType;
  estimatedValueScore: number;
  uniquenessScore: number;
  businessRelevanceScore: number;
  contentOpportunityScore: number;
  assetOpportunityScore: number;
  selectedForDeepScan: boolean;
  selectionReasons: string[];
  rejectionReasons: string[];
};

export type RankableLink = { url: string; label?: string | null };

const negativePath =
  /(?:account|login|sign-?in|sign-?up|register|cart|basket|checkout|privacy|terms|cookies?|legal|refund|returns?|shipping-policy|search|tag\/|author\/|archive|page\/\d+|wp-admin|wp-login|feed|rss|cdn-cgi|tracking|utm_)/i;

const typePatterns: Array<[WebsitePageType, RegExp]> = [
  ["LEGAL", /privacy|terms|cookie|legal|disclaimer|gdpr|policy/i],
  ["ACCOUNT", /login|sign-?in|account|cart|checkout|basket|wishlist/i],
  ["PRICING", /pricing|plans?|packages?|rates|membership/i],
  ["FAQ", /faq|help|support|questions?/i],
  ["TESTIMONIAL", /testimonial|reviews?|feedback|wall-of-love/i],
  ["CASE_STUDY", /case[-_ ]?stud|success[-_ ]?stor|portfolio|work\b|clients?/i],
  ["USE_CASE", /use[-_ ]?cases?|solutions?|industries|for-[a-z]/i],
  ["FEATURE", /features?|integrations?|capabilities|how-it-works|platform/i],
  ["PRODUCT", /product|shop|collections?|catalog|store|item\//i],
  [
    "SERVICE",
    /services?|treatments?|menu|solutions?|offerings?|what-we-do/i,
  ],
  ["GALLERY", /gallery|photos?|lookbook|portfolio|before[-_ ]?after/i],
  ["LOCATION", /locations?|branches?|stores?|areas?|coverage/i],
  ["ABOUT", /about|our-story|team|company|mission|who-we-are/i],
  ["CONTACT", /contact|booking|book-now|appointments?|get-in-touch/i],
  ["BLOG", /blog|news|articles?|resources?|insights?/i],
];

const businessTypePriorities: Record<BusinessTypeHint, WebsitePageType[]> = {
  saas: [
    "FEATURE",
    "PRICING",
    "USE_CASE",
    "CASE_STUDY",
    "TESTIMONIAL",
    "ABOUT",
    "FAQ",
    "PRODUCT",
  ],
  ecommerce: [
    "PRODUCT",
    "PRICING",
    "TESTIMONIAL",
    "GALLERY",
    "ABOUT",
    "FAQ",
    "SERVICE",
  ],
  local_service: [
    "SERVICE",
    "LOCATION",
    "TESTIMONIAL",
    "GALLERY",
    "FAQ",
    "PRICING",
    "ABOUT",
    "CONTACT",
  ],
  beauty: [
    "SERVICE",
    "PRICING",
    "GALLERY",
    "TESTIMONIAL",
    "ABOUT",
    "FAQ",
    "CONTACT",
  ],
  hospitality: [
    "PRODUCT",
    "SERVICE",
    "GALLERY",
    "LOCATION",
    "PRICING",
    "ABOUT",
    "CONTACT",
    "TESTIMONIAL",
  ],
  agency: [
    "SERVICE",
    "CASE_STUDY",
    "TESTIMONIAL",
    "ABOUT",
    "USE_CASE",
    "PRICING",
    "CONTACT",
  ],
  general: [
    "ABOUT",
    "PRODUCT",
    "SERVICE",
    "PRICING",
    "FEATURE",
    "TESTIMONIAL",
    "FAQ",
    "CONTACT",
  ],
};

export function detectBusinessTypeHint(input: {
  text?: string | null;
  title?: string | null;
  description?: string | null;
  pathHints?: string[];
}): BusinessTypeHint {
  const haystack = [
    input.text,
    input.title,
    input.description,
    ...(input.pathHints ?? []),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  if (
    /saas|software|platform|dashboard|api|subscription|b2b software|cloud app/.test(
      haystack,
    )
  )
    return "saas";
  if (
    /shop|add to cart|shipping|sku|collection|ecommerce|online store|product catalog/.test(
      haystack,
    )
  )
    return "ecommerce";
  if (
    /salon|spa|beauty|hair|nails|aesthetic|barber|facial|massage|treatment/.test(
      haystack,
    )
  )
    return "beauty";
  if (
    /restaurant|cafe|hotel|menu|rooms?|hospitality|dining|brunch|bistro/.test(
      haystack,
    )
  )
    return "hospitality";
  if (
    /agency|studio|consulting|consultancy|creative|marketing firm|professional services/.test(
      haystack,
    )
  )
    return "agency";
  if (
    /plumber|electrician|cleaning|landscap|repair|roofer|hvac|local service|appointment|booking|near me/.test(
      haystack,
    )
  )
    return "local_service";
  return "general";
}

export function detectPageType(url: string, label?: string | null): WebsitePageType {
  try {
    const path = new URL(url).pathname.toLowerCase();
    if (path === "/" || path === "") return "HOME";
    const value = `${path} ${label ?? ""}`;
    for (const [type, pattern] of typePatterns) {
      if (pattern.test(value)) return type;
    }
    return "UNKNOWN";
  } catch {
    return "UNKNOWN";
  }
}

function sameBusinessDomain(left: string, right: string) {
  try {
    const a = new URL(left).hostname.toLowerCase().replace(/^www\./, "");
    const b = new URL(right).hostname.toLowerCase().replace(/^www\./, "");
    return a === b;
  } catch {
    return false;
  }
}

function absoluteUrl(value: string, base: string) {
  try {
    const url = new URL(value, base);
    url.hash = "";
    for (const key of [...url.searchParams.keys()]) {
      if (/^(?:utm_|gclid|fbclid|session|token)/i.test(key))
        url.searchParams.delete(key);
    }
    return url.toString();
  } catch {
    return null;
  }
}

function typeBoost(type: WebsitePageType, businessType: BusinessTypeHint) {
  const priorities = businessTypePriorities[businessType];
  const index = priorities.indexOf(type);
  if (index === -1) {
    if (type === "LEGAL" || type === "ACCOUNT") return 0;
    if (type === "BLOG") return 0.25;
    if (type === "UNKNOWN") return 0.2;
    return 0.35;
  }
  return 1 - index / Math.max(priorities.length, 1);
}

function scoreCandidate(input: {
  type: WebsitePageType;
  businessType: BusinessTypeHint;
  label?: string | null;
  path: string;
}): Omit<
  WebsitePageCandidate,
  "url" | "canonicalUrl" | "title" | "path" | "detectedPageType" | "selectedForDeepScan" | "selectionReasons" | "rejectionReasons"
> {
  const businessRelevance = typeBoost(input.type, input.businessType);
  const entityValue =
    input.type === "PRODUCT" ||
    input.type === "SERVICE" ||
    input.type === "FEATURE" ||
    input.type === "PRICING"
      ? 0.9
      : input.type === "FAQ" ||
          input.type === "TESTIMONIAL" ||
          input.type === "CASE_STUDY"
        ? 0.8
        : input.type === "ABOUT"
          ? 0.65
          : 0.35;
  const contentOpportunity =
    input.type === "FAQ" ||
    input.type === "USE_CASE" ||
    input.type === "FEATURE" ||
    input.type === "TESTIMONIAL"
      ? 0.85
      : input.type === "PRODUCT" || input.type === "SERVICE"
        ? 0.75
        : 0.4;
  const assetOpportunity =
    input.type === "GALLERY" ||
    input.type === "PRODUCT" ||
    input.type === "CASE_STUDY"
      ? 0.85
      : input.type === "SERVICE" || input.type === "ABOUT"
        ? 0.55
        : 0.3;
  const uniqueness = /\/\d{2,}/.test(input.path) ? 0.45 : 0.75;
  const estimatedValueScore =
    businessRelevance * 0.3 +
    entityValue * 0.25 +
    contentOpportunity * 0.2 +
    assetOpportunity * 0.15 +
    uniqueness * 0.1;
  return {
    estimatedValueScore,
    uniquenessScore: uniqueness,
    businessRelevanceScore: businessRelevance,
    contentOpportunityScore: contentOpportunity,
    assetOpportunityScore: assetOpportunity,
  };
}

/**
 * Rank same-domain candidates for deep/fast scan selection.
 * Excludes legal/account noise and prioritises pages by business type.
 */
export function rankWebsitePageCandidates(input: {
  candidates: RankableLink[];
  homepageUrl: string;
  limit: number;
  businessType?: BusinessTypeHint;
  minScore?: number;
}): WebsitePageCandidate[] {
  const businessType = input.businessType ?? "general";
  const minScore = input.minScore ?? 0.28;
  const seen = new Set<string>();
  const ranked: WebsitePageCandidate[] = [];

  for (const candidate of input.candidates) {
    const url = absoluteUrl(candidate.url, input.homepageUrl);
    if (!url || !sameBusinessDomain(url, input.homepageUrl)) continue;
    if (url === input.homepageUrl || seen.has(url)) continue;
    seen.add(url);

    let path = "/";
    try {
      path = new URL(url).pathname || "/";
    } catch {
      continue;
    }
    const value = `${path} ${candidate.label ?? ""}`;
    const type = detectPageType(url, candidate.label);
    const rejectionReasons: string[] = [];
    if (negativePath.test(value) || type === "LEGAL" || type === "ACCOUNT") {
      rejectionReasons.push("Low-value or excluded path");
      ranked.push({
        url,
        path,
        title: candidate.label,
        detectedPageType: type,
        estimatedValueScore: 0,
        uniquenessScore: 0,
        businessRelevanceScore: 0,
        contentOpportunityScore: 0,
        assetOpportunityScore: 0,
        selectedForDeepScan: false,
        selectionReasons: [],
        rejectionReasons,
      });
      continue;
    }

    const scores = scoreCandidate({
      type,
      businessType,
      label: candidate.label,
      path,
    });
    const selectionReasons: string[] = [];
    if (scores.businessRelevanceScore >= 0.6)
      selectionReasons.push(`High relevance for ${businessType}`);
    if (scores.contentOpportunityScore >= 0.7)
      selectionReasons.push("Strong content opportunity");
    if (scores.assetOpportunityScore >= 0.7)
      selectionReasons.push("Likely useful visual assets");

    ranked.push({
      url,
      path,
      title: candidate.label,
      detectedPageType: type,
      ...scores,
      selectedForDeepScan: false,
      selectionReasons,
      rejectionReasons:
        scores.estimatedValueScore < minScore
          ? ["Below minimum value score"]
          : [],
    });
  }

  const ordered = ranked
    .filter((item) => item.rejectionReasons.length === 0)
    .sort(
      (left, right) =>
        right.estimatedValueScore - left.estimatedValueScore ||
        left.url.localeCompare(right.url),
    );

  const selected: WebsitePageCandidate[] = [];
  const typeCounts = new Map<WebsitePageType, number>();
  for (const item of ordered) {
    if (selected.length >= input.limit) break;
    // Keep diversity: at most 3 product pages unless ecommerce.
    const count = typeCounts.get(item.detectedPageType) ?? 0;
    const maxOfType =
      item.detectedPageType === "PRODUCT" && businessType === "ecommerce"
        ? 6
        : item.detectedPageType === "PRODUCT" ||
            item.detectedPageType === "SERVICE"
          ? 3
          : 2;
    if (count >= maxOfType) continue;
    typeCounts.set(item.detectedPageType, count + 1);
    selected.push({
      ...item,
      selectedForDeepScan: true,
      selectionReasons: [
        ...item.selectionReasons,
        `Ranked #${selected.length + 1}`,
      ],
    });
  }

  // Attach non-selected for observability.
  const selectedUrls = new Set(selected.map((item) => item.url));
  return [
    ...selected,
    ...ranked
      .filter((item) => !selectedUrls.has(item.url))
      .map((item) => ({ ...item, selectedForDeepScan: false })),
  ];
}

/** Convenience: return only selected URLs for scraping. */
export function selectWebsitePageUrls(input: {
  candidates: RankableLink[];
  homepageUrl: string;
  limit: number;
  businessType?: BusinessTypeHint;
}): Array<{ url: string; label: string | null }> {
  return rankWebsitePageCandidates(input)
    .filter((item) => item.selectedForDeepScan)
    .map((item) => ({
      url: item.url,
      label: item.title ?? null,
    }));
}
