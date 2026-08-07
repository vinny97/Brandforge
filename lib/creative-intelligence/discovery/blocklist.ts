/** Domains and host fragments that must never be saved as competitors. */
export const COMPETITOR_DOMAIN_BLOCKLIST = [
  "tripadvisor.com",
  "tripadvisor.co.uk",
  "yelp.com",
  "yelp.co.uk",
  "trustpilot.com",
  "reddit.com",
  "quora.com",
  "wikipedia.org",
  "pinterest.com",
  "medium.com",
  "just-eat.co.uk",
  "justeat.co.uk",
  "deliveroo.co.uk",
  "ubereats.com",
  "checkatrade.com",
  "yell.com",
  "thomsonlocal.com",
  "gumtree.com",
  "ebay.com",
  "ebay.co.uk",
  "amazon.com",
  "amazon.co.uk",
  "facebook.com",
  "instagram.com",
  "linkedin.com",
  "tiktok.com",
  "youtube.com",
  "x.com",
  "twitter.com",
  "google.com",
  "maps.google.com",
  "bing.com",
  "apple.com",
  "booking.com",
  "opentable.com",
  "thefork.com",
  "timeout.com",
  "foursquare.com",
  "crunchbase.com",
  "producthunt.com",
  "g2.com",
  "capterra.com",
  "glassdoor.com",
  "indeed.com",
  "clutch.co",
  "sortlist.com",
  "bark.com",
  "ratedpeople.com",
  "mybuilder.com",
  "houzz.com",
  "angi.com",
  "homeadvisor.com",
  "nextdoor.com",
] as const;

const PATH_BLOCK_PATTERNS = [
  /\/groups\//i,
  /\/share\//i,
  /\/sharer\//i,
  /\/dialog\//i,
  /\/search\b/i,
  /\/collections?\//i,
  /\/category\//i,
  /\/categories\//i,
  /\/best[-_]/i,
  /\/top[-_]?\d+/i,
  /\/news\//i,
  /\/article\//i,
  /\/blog\/.*list/i,
  /\/directory\//i,
  /\/listings?\//i,
];

export function normalizeDomain(value?: string | null): string | null {
  if (!value?.trim()) return null;
  try {
    const withProtocol = value.includes("://") ? value : `https://${value}`;
    const host = new URL(withProtocol).hostname.toLowerCase().replace(/^www\./, "");
    return host || null;
  } catch {
    return value
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, "")
      .replace(/^www\./, "")
      .split("/")[0] || null;
  }
}

export function isBlockedCompetitorDomain(domain?: string | null): boolean {
  const host = normalizeDomain(domain);
  if (!host) return false;
  return COMPETITOR_DOMAIN_BLOCKLIST.some(
    (blocked) => host === blocked || host.endsWith(`.${blocked}`),
  );
}

export function isBlockedCompetitorUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (isBlockedCompetitorDomain(parsed.hostname)) return true;
    const path = `${parsed.pathname}${parsed.search}`;
    if (PATH_BLOCK_PATTERNS.some((pattern) => pattern.test(path))) return true;
    // Social profile-only pages are not competitors themselves.
    if (
      /facebook\.com|instagram\.com|linkedin\.com|tiktok\.com|x\.com|twitter\.com/i.test(
        parsed.hostname,
      )
    ) {
      return true;
    }
    return false;
  } catch {
    return true;
  }
}

export function looksLikeDirectoryOrListicle(input: {
  title?: string;
  description?: string;
  url?: string;
}): boolean {
  const text = `${input.title ?? ""} ${input.description ?? ""} ${input.url ?? ""}`.toLowerCase();
  return (
    /\b(best|top\s*\d+|near me|directory|list of|alternatives to|vs\.?|compared|reviews of)\b/.test(
      text,
    ) ||
    /\b(tripadvisor|yelp|trustpilot|checkatrade|yell)\b/.test(text)
  );
}
