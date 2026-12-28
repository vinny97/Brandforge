import "server-only";

import { resolveMx } from "node:dns/promises";

export type FreeWebsiteFetchResult = {
  pagesFetched: string[];
  combinedText: string;
  emails: string[];
  primaryEmail: string | null;
  mxVerified: boolean;
};

const FETCH_TIMEOUT_MS = 7_000;
const MAX_HTML_BYTES = 350_000;
const MAX_COMBINED_TEXT_CHARS = 6_000;

const EMAIL_REGEX =
  /\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,10}\b/g;

const IGNORED_EMAIL_PATTERN =
  /^(?:noreply|no-reply|donotreply|do-not-reply|postmaster|mailer-daemon|abuse|privacy|gdpr|dpo|webmaster|root|admin@wordpress)|@(?:example\.|(?:[\w-]+\.)*sentry\.io|(?:[\w-]+\.)*wixpress\.com|squarespace\.com|shopify\.com|wordpress\.|googleusercontent\.com|googleapis\.com|w3\.org|schema\.org|cloudflare\.com|facebook\.com|instagram\.com)|\.(?:png|jpg|jpeg|webp|gif|svg|css|js)$/i;

const PREFERRED_LOCAL_PARTS = [
  "hello",
  "info",
  "enquiries",
  "enquiry",
  "contact",
  "bookings",
  "booking",
  "studio",
  "salon",
  "team",
  "office",
  "sales",
];

function isPublicHttpUrl(raw: string): URL | null {
  try {
    const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    const host = url.hostname.toLowerCase();
    if (
      !host ||
      host === "localhost" ||
      host.endsWith(".local") ||
      host.endsWith(".internal") ||
      /^(127\.|10\.|192\.168\.|169\.254\.|0\.|172\.(1[6-9]|2\d|3[0-1])\.)/.test(
        host,
      )
    ) {
      return null;
    }
    return url;
  } catch {
    return null;
  }
}

function htmlToReadableText(html: string): string {
  return html
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, " ")
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, " ")
    .replace(/<noscript\b[^<]*(?:(?!<\/noscript>)<[^<]*)*<\/noscript>/gi, " ")
    .replace(/<svg\b[^<]*(?:(?!<\/svg>)<[^<]*)*<\/svg>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<\/(p|div|li|h[1-6]|br|tr|section|article)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&pound;/gi, "£")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
}

function extractEmailsFromHtml(html: string): string[] {
  const found = new Set<string>();

  // 1. Explicit mailto: links first.
  const mailtoMatches = html.matchAll(/mailto:([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,10})/gi);
  for (const match of mailtoMatches) {
    const email = match[1]?.trim().toLowerCase();
    if (email && !IGNORED_EMAIL_PATTERN.test(email)) found.add(email);
  }

  // 2. Visible text emails.
  const decoded = html
    .replace(/&#64;|\[at\]|\(at\)/gi, "@")
    .replace(/&#46;|\[dot\]|\(dot\)/gi, ".");
  const matches = decoded.match(EMAIL_REGEX) ?? [];
  for (const raw of matches) {
    const email = raw.trim().toLowerCase();
    if (!IGNORED_EMAIL_PATTERN.test(email)) found.add(email);
  }

  return [...found];
}

function discoverSubpageUrls(baseUrl: URL, html: string): string[] {
  const candidates = new Set<string>();
  const hrefMatches = html.matchAll(/href=["']([^"'#]+)["']/gi);
  for (const match of hrefMatches) {
    const href = match[1]?.trim();
    if (!href) continue;
    if (!/\/?(contact|about|book|enquir|team)/i.test(href)) continue;
    try {
      const resolved = new URL(href, baseUrl);
      if (resolved.hostname === baseUrl.hostname) {
        candidates.add(resolved.toString());
      }
    } catch {
      // ignore invalid href
    }
  }
  // Always include standard /contact and /about fallbacks.
  candidates.add(new URL("/contact", baseUrl.origin).toString());
  candidates.add(new URL("/about", baseUrl.origin).toString());
  candidates.delete(baseUrl.toString());
  return [...candidates].slice(0, 2);
}

async function fetchHtmlPage(url: string): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      method: "GET",
      redirect: "follow",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; BrandForgeOutreachBot/1.0; +https://brand-forge.co.uk)",
        Accept: "text/html,application/xhtml+xml",
      },
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const contentType = response.headers.get("content-type") ?? "";
    if (!/text\/html|application\/xhtml/i.test(contentType)) return null;
    const text = await response.text();
    return text.slice(0, MAX_HTML_BYTES);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function rankBestEmail(emails: string[], businessDomain: string): string | null {
  if (!emails.length) return null;
  const domainClean = businessDomain.toLowerCase().replace(/^www\./, "");
  const scored = emails.map((email) => {
    const [local = "", domain = ""] = email.split("@");
    let score = 0;
    if (domain === domainClean || domain.endsWith(`.${domainClean}`)) {
      score += 50;
    }
    if (PREFERRED_LOCAL_PARTS.includes(local)) {
      score += 20;
    }
    // Slight penalty for generic free webmail vs corporate domain (UK PECR prefers corporate).
    if (/^(gmail|hotmail|outlook|yahoo|icloud|aol|live|btinternet)\./i.test(domain)) {
      score -= 15;
    }
    return { email, score };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored[0]?.email ?? null;
}

export async function verifyEmailDomainMx(email: string): Promise<boolean> {
  const domain = email.split("@")[1]?.trim().toLowerCase();
  if (!domain) return false;
  try {
    const records = await resolveMx(domain);
    return Array.isArray(records) && records.length > 0;
  } catch {
    return false;
  }
}

/**
 * Direct, 100% free website fetcher (no Firecrawl).
 * Fetches homepage + up to 2 contact/about pages, extracts readable text for
 * Gemini personalisation, discovers public business emails, and checks DNS MX.
 */
export async function fetchBusinessWebsiteFree(
  websiteUrl: string,
): Promise<FreeWebsiteFetchResult> {
  const parsed = isPublicHttpUrl(websiteUrl);
  if (!parsed) {
    return {
      pagesFetched: [],
      combinedText: "",
      emails: [],
      primaryEmail: null,
      mxVerified: false,
    };
  }

  const pagesFetched: string[] = [];
  const textChunks: string[] = [];
  const emailSet = new Set<string>();

  const homeHtml = await fetchHtmlPage(parsed.toString());
  if (homeHtml) {
    pagesFetched.push(parsed.toString());
    textChunks.push(htmlToReadableText(homeHtml).slice(0, 3_500));
    for (const email of extractEmailsFromHtml(homeHtml)) emailSet.add(email);

    const subpages = discoverSubpageUrls(parsed, homeHtml);
    const subResults = await Promise.all(
      subpages.map(async (subUrl) => ({
        url: subUrl,
        html: await fetchHtmlPage(subUrl),
      })),
    );
    for (const sub of subResults) {
      if (!sub.html) continue;
      pagesFetched.push(sub.url);
      textChunks.push(htmlToReadableText(sub.html).slice(0, 1_500));
      for (const email of extractEmailsFromHtml(sub.html)) emailSet.add(email);
    }
  }

  const emails = [...emailSet].slice(0, 10);
  const primaryEmail = rankBestEmail(emails, parsed.hostname);
  const mxVerified = primaryEmail
    ? await verifyEmailDomainMx(primaryEmail)
    : false;

  return {
    pagesFetched,
    combinedText: textChunks.join("\n\n").slice(0, MAX_COMBINED_TEXT_CHARS),
    emails,
    primaryEmail,
    mxVerified,
  };
}
