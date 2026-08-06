import "server-only";

import {
  buildMetaLibraryPageUrl,
  extractMetaPageId,
} from "@/lib/creative-intelligence/meta-page";
import { getFirecrawlCompetitorApiKey } from "@/lib/config/features";
import { normalizeDomain } from "./blocklist";
import { extractProfileFromHomepageText } from "./homepage-extract";
import type { ScrapedCompetitorProfile } from "./types";

const API_BASE = "https://api.firecrawl.dev/v2";

function absoluteUrl(value: unknown, base: string) {
  if (typeof value !== "string") return null;
  try {
    return new URL(value, base).toString();
  } catch {
    return null;
  }
}

function collectLinks(value: unknown, base: string): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      if (typeof item === "string") return absoluteUrl(item, base);
      if (item && typeof item === "object" && "url" in item) {
        return absoluteUrl((item as { url?: unknown }).url, base);
      }
      return null;
    })
    .filter((item): item is string => Boolean(item));
}

/**
 * Scrape a shortlisted competitor homepage for name, description, and socials.
 */
export async function scrapeCompetitorHomepage(input: {
  url: string;
  fallbackName?: string;
  apiKey?: string;
  fetcher?: typeof fetch;
}): Promise<ScrapedCompetitorProfile | null> {
  // Competitor shortlist scrape uses KEY_2 (separate from website-scan key).
  const apiKey = input.apiKey ?? getFirecrawlCompetitorApiKey();
  if (!apiKey?.trim()) return null;

  const fetcher = input.fetcher ?? fetch;
  let homepageUrl = input.url;
  try {
    homepageUrl = new URL(input.url).origin + "/";
  } catch {
    return null;
  }

  try {
    const response = await fetcher(`${API_BASE}/scrape`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      signal: AbortSignal.timeout(35_000),
      body: JSON.stringify({
        url: homepageUrl,
        formats: ["markdown", "links", "branding"],
        onlyMainContent: true,
        blockAds: true,
        removeBase64Images: true,
        timeout: 30_000,
      }),
    });
    const payload = (await response.json()) as {
      success?: boolean;
      data?: {
        metadata?: Record<string, unknown>;
        markdown?: string;
        links?: unknown;
        branding?: Record<string, unknown>;
      };
      error?: string;
    };
    if (!response.ok || !payload.data) return null;

    const meta = payload.data.metadata ?? {};
    const title =
      (typeof meta.title === "string" && meta.title.trim()) ||
      (typeof meta.ogTitle === "string" && meta.ogTitle.trim()) ||
      input.fallbackName ||
      normalizeDomain(homepageUrl) ||
      "Competitor";
    const description =
      (typeof meta.description === "string" && meta.description.trim()) ||
      (typeof meta.ogDescription === "string" && meta.ogDescription.trim()) ||
      null;

    const links = collectLinks(payload.data.links, homepageUrl);
    const facebookUrl =
      links.find(
        (link) =>
          /facebook\.com\//i.test(link) &&
          !/\/(sharer|share|dialog|groups)\//i.test(link),
      ) || null;
    const instagramUrl =
      links.find((link) => /instagram\.com\//i.test(link)) || null;
    const metaPageId = facebookUrl
      ? extractMetaPageId({ pageUrl: facebookUrl, libraryUrl: facebookUrl })
      : null;

    const extracted = extractProfileFromHomepageText({
      title,
      description,
      markdown: payload.data.markdown ?? null,
    });

    return {
      name: title.replace(/\s*[|–—-].*$/, "").trim().slice(0, 120),
      websiteUrl: homepageUrl,
      domain: normalizeDomain(homepageUrl),
      locationText: extracted.locationText ?? null,
      shortDescription: extracted.shortDescription ?? null,
      positioning: extracted.positioning ?? null,
      offerings: extracted.offerings,
      facebookUrl,
      instagramUrl,
      metaPageId: metaPageId ?? null,
      metaLibraryUrl: metaPageId
        ? buildMetaLibraryPageUrl({
            pageId: metaPageId,
            activeStatus: "active",
            countryCode: "ALL",
          })
        : null,
    };
  } catch {
    return null;
  }
}
