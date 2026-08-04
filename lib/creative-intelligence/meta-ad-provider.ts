import "server-only";

import { getServerEnvironment } from "@/lib/config/env";

export type MetaAdCollectionInput = {
  pageId?: string;
  libraryUrl?: string;
  searchTerm?: string;
  country?: string;
  activeStatus?: "ACTIVE" | "ALL";
  mediaTypes?: Array<"IMAGE" | "CAROUSEL">;
  maxResults: number;
};

export type MetaAdCollectionOutput = {
  records: unknown[];
  providerRunId?: string;
};

/**
 * Keeps the creative-intelligence domain independent of an individual ad-data
 * provider. Providers may return their native payload; normalisation happens
 * after this boundary and is shared by every provider implementation.
 */
export interface MetaAdCollectionProvider {
  collectAds(input: MetaAdCollectionInput): Promise<MetaAdCollectionOutput>;
}

function adLibrarySearchUrl(searchTerm: string, country: string) {
  const url = new URL("https://www.facebook.com/ads/library/");
  url.searchParams.set("active_status", "all");
  url.searchParams.set("ad_type", "all");
  url.searchParams.set("country", country);
  url.searchParams.set("media_type", "all");
  url.searchParams.set("search_type", "keyword_unordered");
  url.searchParams.set("q", searchTerm);
  return url.toString();
}

export function buildApifyActorInput(input: MetaAdCollectionInput) {
  const country = input.country?.trim().toUpperCase() || "ALL";
  const sourceUrl = input.pageId
    ? `https://www.facebook.com/profile.php?id=${encodeURIComponent(input.pageId)}`
    : input.libraryUrl?.trim() ||
      (input.searchTerm
        ? adLibrarySearchUrl(input.searchTerm.trim(), country)
        : undefined);
  if (!sourceUrl)
    throw new Error("A Meta page, library URL or search term is required.");

  // curious_coder/facebook-ads-library-scraper accepts page or Ad Library URLs,
  // not a keyword-based API payload. Keyword sources are therefore converted to
  // an equivalent public Ad Library search URL before the actor is called.
  return {
    urls: [{ url: sourceUrl }],
    limitPerSource: input.maxResults,
    scrapeAdDetails: true,
    "scrapePageAds.activeStatus":
      input.activeStatus === "ACTIVE" ? "active" : "all",
    "scrapePageAds.countryCode": country,
  };
}

export class ApifyMetaAdProvider implements MetaAdCollectionProvider {
  async collectAds(
    input: MetaAdCollectionInput,
  ): Promise<MetaAdCollectionOutput> {
    const environment = getServerEnvironment();
    if (!environment.APIFY_TOKEN || !environment.APIFY_META_ADS_ACTOR_ID)
      throw new Error(
        "Meta Ad Library collection is not configured. Add the Apify token and actor ID before refreshing a source.",
      );

    const actorId = environment.APIFY_META_ADS_ACTOR_ID.replace("/", "~");
    const endpoint = `https://api.apify.com/v2/acts/${encodeURIComponent(actorId)}/run-sync-get-dataset-items?token=${encodeURIComponent(environment.APIFY_TOKEN)}`;
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(buildApifyActorInput(input)),
      signal: AbortSignal.timeout(120_000),
    });
    if (!response.ok)
      throw new Error(`Apify collection failed with HTTP ${response.status}.`);

    const payload: unknown = await response.json();
    return { records: Array.isArray(payload) ? payload : [] };
  }
}
