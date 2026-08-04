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
  providerCostUsd?: number;
};

/**
 * Keeps the creative-intelligence domain independent of an individual ad-data
 * provider. Providers may return their native payload; normalisation happens
 * after this boundary and is shared by every provider implementation.
 */
export interface MetaAdCollectionProvider {
  collectAds(input: MetaAdCollectionInput): Promise<MetaAdCollectionOutput>;
}

/** Recommended Apify actor for Meta Ad Library commercial ads. */
export const DEFAULT_APIFY_META_ADS_ACTOR_ID =
  "curious_coder/facebook-ads-library-scraper";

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

function adLibraryPageUrl(pageId: string, country: string) {
  const url = new URL("https://www.facebook.com/ads/library/");
  url.searchParams.set("active_status", "all");
  url.searchParams.set("ad_type", "all");
  url.searchParams.set("country", country === "ALL" ? "ALL" : country);
  url.searchParams.set("view_all_page_id", pageId);
  url.searchParams.set("search_type", "page");
  url.searchParams.set("media_type", "all");
  return url.toString();
}

export function buildApifyActorInput(input: MetaAdCollectionInput) {
  const country = input.country?.trim().toUpperCase() || "ALL";
  // Prefer Ad Library page view URLs — they scrape more reliably than profile URLs.
  const sourceUrl = input.pageId
    ? adLibraryPageUrl(input.pageId.trim(), country)
    : input.libraryUrl?.trim() ||
      (input.searchTerm
        ? adLibrarySearchUrl(input.searchTerm.trim(), country)
        : undefined);
  if (!sourceUrl)
    throw new Error("A Meta page, library URL or search term is required.");

  // curious_coder/facebook-ads-library-scraper accepts page or Ad Library URLs.
  // Keyword sources are converted to a public Ad Library search URL first.
  return {
    urls: [{ url: sourceUrl }],
    limitPerSource: input.maxResults,
    scrapeAdDetails: true,
    "scrapePageAds.activeStatus":
      input.activeStatus === "ACTIVE" ? "active" : "all",
    "scrapePageAds.countryCode": country,
  };
}

type ApifyRunResponse = {
  data?: {
    id?: string;
    status?: string;
    defaultDatasetId?: string;
    usageTotalUsd?: number;
    stats?: { computeUnits?: number };
  };
};

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function readJson(response: Response) {
  try {
    return (await response.json()) as unknown;
  } catch {
    return null;
  }
}

/**
 * Apify Meta Ad Library provider.
 *
 * Uses async actor runs + dataset fetch instead of the short-lived sync
 * endpoint so weekly collection is less likely to time out at ~120s.
 */
export class ApifyMetaAdProvider implements MetaAdCollectionProvider {
  async collectAds(
    input: MetaAdCollectionInput,
  ): Promise<MetaAdCollectionOutput> {
    const environment = getServerEnvironment();
    const token = environment.APIFY_TOKEN;
    const configuredActor =
      environment.APIFY_META_ADS_ACTOR_ID || DEFAULT_APIFY_META_ADS_ACTOR_ID;
    if (!token)
      throw new Error(
        "Meta Ad Library collection is not configured. Add APIFY_TOKEN before refreshing a source.",
      );

    const actorId = configuredActor.replace("/", "~");
    const actorInput = buildApifyActorInput(input);
    const startUrl = `https://api.apify.com/v2/acts/${encodeURIComponent(actorId)}/runs?token=${encodeURIComponent(token)}&waitForFinish=0`;
    const startResponse = await fetch(startUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(actorInput),
      signal: AbortSignal.timeout(60_000),
    });
    if (!startResponse.ok) {
      const body = await readJson(startResponse);
      throw new Error(
        `Apify run could not start (HTTP ${startResponse.status}). ${
          typeof body === "object" && body && "error" in body
            ? JSON.stringify((body as { error: unknown }).error)
            : ""
        }`.trim(),
      );
    }

    const started = (await startResponse.json()) as ApifyRunResponse;
    const runId = started.data?.id;
    const datasetId = started.data?.defaultDatasetId;
    if (!runId || !datasetId)
      throw new Error("Apify did not return a run id or dataset id.");

    const terminal = new Set([
      "SUCCEEDED",
      "FAILED",
      "ABORTED",
      "TIMED-OUT",
    ]);
    let status = started.data?.status ?? "RUNNING";
    let usageTotalUsd = started.data?.usageTotalUsd;
    const deadline = Date.now() + 8 * 60_000;
    while (!terminal.has(status) && Date.now() < deadline) {
      await sleep(4_000);
      const pollResponse = await fetch(
        `https://api.apify.com/v2/actor-runs/${encodeURIComponent(runId)}?token=${encodeURIComponent(token)}`,
        { signal: AbortSignal.timeout(30_000) },
      );
      if (!pollResponse.ok)
        throw new Error(
          `Apify run status failed with HTTP ${pollResponse.status}.`,
        );
      const polled = (await pollResponse.json()) as ApifyRunResponse;
      status = polled.data?.status ?? status;
      usageTotalUsd = polled.data?.usageTotalUsd ?? usageTotalUsd;
    }

    if (status !== "SUCCEEDED")
      throw new Error(
        `Apify Meta Ad Library collection finished with status ${status}.`,
      );

    const itemsResponse = await fetch(
      `https://api.apify.com/v2/datasets/${encodeURIComponent(datasetId)}/items?token=${encodeURIComponent(token)}&clean=true&format=json`,
      { signal: AbortSignal.timeout(60_000) },
    );
    if (!itemsResponse.ok)
      throw new Error(
        `Apify dataset fetch failed with HTTP ${itemsResponse.status}.`,
      );
    const payload: unknown = await itemsResponse.json();
    return {
      records: Array.isArray(payload) ? payload : [],
      providerRunId: runId,
      providerCostUsd:
        typeof usageTotalUsd === "number" && Number.isFinite(usageTotalUsd)
          ? usageTotalUsd
          : undefined,
    };
  }
}
