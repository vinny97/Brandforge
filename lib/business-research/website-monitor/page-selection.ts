/**
 * Select high-value customer pages for Firecrawl monitoring.
 * Never monitor privacy/login/cart noise.
 */

const PRIORITY_PATTERNS: Array<{ pattern: RegExp; score: number; label: string }> =
  [
    { pattern: /\/pricing|\/plans?|\/packages?/i, score: 100, label: "pricing" },
    {
      pattern: /\/products?\/|\/shop|\/collections?|\/menu/i,
      score: 95,
      label: "products",
    },
    {
      pattern: /\/services?|\/treatments?|\/solutions?/i,
      score: 90,
      label: "services",
    },
    {
      pattern: /\/features?|\/platform|\/how-it-works|\/changelog/i,
      score: 85,
      label: "features",
    },
    { pattern: /\/offers?|\/promo|\/deals?/i, score: 80, label: "offers" },
    {
      pattern: /\/about|\/our-story|\/company/i,
      score: 70,
      label: "positioning",
    },
    {
      pattern: /\/locations?|\/contact|\/find-us/i,
      score: 65,
      label: "location",
    },
    {
      pattern: /\/blog|\/news|\/articles?|\/resources?/i,
      score: 50,
      label: "content",
    },
  ];

const EXCLUDE =
  /privacy|terms|cookie|login|sign-?in|account|cart|checkout|wishlist|wp-admin|cdn-cgi|tag\/|author\//i;

function sameDomain(url: string, homepage: string) {
  try {
    const a = new URL(url).hostname.replace(/^www\./, "").toLowerCase();
    const b = new URL(homepage).hostname.replace(/^www\./, "").toLowerCase();
    return a === b;
  } catch {
    return false;
  }
}

function normalizeHomepage(url: string) {
  try {
    const parsed = new URL(url);
    parsed.hash = "";
    parsed.search = "";
    if (!parsed.pathname || parsed.pathname === "") parsed.pathname = "/";
    return parsed.toString();
  } catch {
    return url;
  }
}

/**
 * Build the monitored URL set for a brand.
 * Always includes homepage; adds up to `maxExtra` high-value pages.
 */
export function selectMonitoredPageUrls(input: {
  homepageUrl: string;
  candidateUrls?: string[];
  maxExtra?: number;
}): { urls: string[]; reasons: string[] } {
  const homepage = normalizeHomepage(input.homepageUrl);
  const maxExtra = input.maxExtra ?? 6;
  const urls = [homepage];
  const reasons = ["homepage"];
  const seen = new Set([homepage.replace(/\/$/, "").toLowerCase()]);

  const scored = (input.candidateUrls ?? [])
    .filter((url) => sameDomain(url, homepage))
    .filter((url) => !EXCLUDE.test(url))
    .map((url) => {
      let score = 0;
      let label = "other";
      for (const entry of PRIORITY_PATTERNS) {
        if (entry.pattern.test(url)) {
          score = entry.score;
          label = entry.label;
          break;
        }
      }
      try {
        const path = new URL(url).pathname;
        if (path === "/" || path === "") score = 0;
      } catch {
        score = 0;
      }
      return { url, score, label };
    })
    .filter((item) => item.score >= 50)
    .sort((a, b) => b.score - a.score);

  for (const item of scored) {
    const key = item.url.replace(/\/$/, "").toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    urls.push(item.url);
    reasons.push(item.label);
    if (urls.length >= maxExtra + 1) break;
  }

  return { urls: urls.slice(0, maxExtra + 1), reasons };
}

/** Plain-language goal for Firecrawl meaningful-change judging. */
export function defaultWebsiteMonitorGoal(businessName?: string | null) {
  const name = businessName?.trim() || "this business";
  return [
    `Alert when ${name}'s website adds or changes products, services, prices, offers, features,`,
    "testimonials, locations, or core positioning.",
    "Ignore cookie banners, privacy/legal wording, login/cart chrome, and purely cosmetic layout noise.",
  ].join(" ");
}
