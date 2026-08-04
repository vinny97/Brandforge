import "server-only";

import {
  buildMetaLibraryPageUrl,
  extractMetaPageId,
  isKeywordLibrarySearchUrl,
  isPageSpecificLibraryUrl,
  META_COMPETITOR_COLLECTION_DEFAULTS,
  type MetaActiveStatus,
} from "@/lib/creative-intelligence/meta-page";
import { getServerEnvironment } from "@/lib/config/env";

export type MetaAdCollectionInput = {
  pageId?: string;
  libraryUrl?: string;
  /** Discovery-only. Never pass this for approved competitor monitoring. */
  searchTerm?: string;
  country?: string;
  activeStatus?: "ACTIVE" | "ALL" | "active" | "all";
  mediaTypes?: Array<"IMAGE" | "CAROUSEL">;
  maxResults: number;
  sortBy?: "impressions_desc" | "relevancy_monthly_grouped";
  /**
   * When true (default for monitoring), only page-specific URLs/IDs are accepted.
   * Keyword URLs and name search are rejected.
   */
  requireExactPage?: boolean;
};

export type MetaAdCollectionOutput = {
  records: unknown[];
  providerRunId?: string;
  providerCostUsd?: number;
  sourceUrl?: string;
  collectionMode?: "ACTIVE" | "HISTORICAL_FALLBACK" | "KEYWORD_DISCOVERY" | "PAGE";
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

function normaliseActiveStatus(
  value?: MetaAdCollectionInput["activeStatus"],
): MetaActiveStatus {
  if (!value) return META_COMPETITOR_COLLECTION_DEFAULTS.activeStatus;
  const lower = String(value).toLowerCase();
  return lower === "active" ? "active" : "all";
}

function adLibrarySearchUrl(
  searchTerm: string,
  country: string,
  activeStatus: MetaActiveStatus,
) {
  const url = new URL("https://www.facebook.com/ads/library/");
  url.searchParams.set("active_status", activeStatus);
  url.searchParams.set("ad_type", "all");
  url.searchParams.set("country", country);
  url.searchParams.set("media_type", "all");
  url.searchParams.set("search_type", "keyword_unordered");
  url.searchParams.set("q", searchTerm);
  return url.toString();
}

type BuiltApifyInput = {
  urls: Array<{ url: string }>;
  limitPerSource: number;
  scrapeAdDetails: boolean;
  "scrapePageAds.activeStatus": string;
  "scrapePageAds.countryCode": string;
  "scrapePageAds.period": string;
  "scrapePageAds.sortBy": string;
  sourceUrl: string;
  collectionMode: NonNullable<MetaAdCollectionOutput["collectionMode"]>;
  pageId: string | null;
};

function buildApifyActorInputInternal(
  input: MetaAdCollectionInput,
): BuiltApifyInput {
  const country =
    input.country?.trim().toUpperCase() ||
    META_COMPETITOR_COLLECTION_DEFAULTS.countryCode;
  const activeStatus = normaliseActiveStatus(input.activeStatus);
  // Default: exact page required. Discovery callers pass requireExactPage: false.
  const requireExactPage = input.requireExactPage !== false;
  const pageId =
    input.pageId?.trim() && /^\d{5,30}$/.test(input.pageId.trim())
      ? input.pageId.trim()
      : extractMetaPageId({
          pageId: input.pageId,
          libraryUrl: input.libraryUrl,
          pageUrl: input.libraryUrl,
        });

  let sourceUrl: string | undefined;
  let collectionMode: BuiltApifyInput["collectionMode"] = "PAGE";

  if (pageId) {
    sourceUrl = buildMetaLibraryPageUrl({
      pageId,
      activeStatus,
      countryCode: country,
    });
    collectionMode =
      activeStatus === "active" ? "ACTIVE" : "HISTORICAL_FALLBACK";
  } else if (input.libraryUrl?.trim()) {
    const libraryUrl = input.libraryUrl.trim();
    if (isKeywordLibrarySearchUrl(libraryUrl) && requireExactPage) {
      throw new Error(
        "Broad keyword Ad Library URLs cannot be used for competitor monitoring. Resolve an exact Meta page ID first.",
      );
    }
    if (requireExactPage && !isPageSpecificLibraryUrl(libraryUrl)) {
      throw new Error(
        "Competitor monitoring requires a page-specific Meta Ad Library URL with view_all_page_id.",
      );
    }
    sourceUrl = libraryUrl;
    collectionMode = isKeywordLibrarySearchUrl(libraryUrl)
      ? "KEYWORD_DISCOVERY"
      : "PAGE";
  } else if (input.searchTerm?.trim()) {
    if (requireExactPage) {
      throw new Error(
        "Competitor monitoring requires a verified Meta page ID. Keyword search is discovery-only.",
      );
    }
    sourceUrl = adLibrarySearchUrl(
      input.searchTerm.trim(),
      country,
      activeStatus,
    );
    collectionMode = "KEYWORD_DISCOVERY";
  }

  if (!sourceUrl)
    throw new Error(
      requireExactPage
        ? "A verified Meta page ID is required for competitor monitoring."
        : "A Meta page, library URL or search term is required.",
    );

  return {
    urls: [{ url: sourceUrl }],
    limitPerSource:
      input.maxResults || META_COMPETITOR_COLLECTION_DEFAULTS.limitPerSource,
    scrapeAdDetails: META_COMPETITOR_COLLECTION_DEFAULTS.scrapeAdDetails,
    "scrapePageAds.activeStatus": activeStatus,
    "scrapePageAds.countryCode": country,
    "scrapePageAds.period": "",
    "scrapePageAds.sortBy":
      input.sortBy ?? META_COMPETITOR_COLLECTION_DEFAULTS.sortBy,
    sourceUrl,
    collectionMode,
    pageId: pageId ?? null,
  };
}

/** Actor input for Apify (no BrandForge-only metadata). */
export function buildApifyActorInput(input: MetaAdCollectionInput) {
  const {
    sourceUrl: _sourceUrl,
    collectionMode: _mode,
    pageId: _pageId,
    ...actorInput
  } = buildApifyActorInputInternal(input);
  return actorInput;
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
    const built = buildApifyActorInputInternal(input);
    const {
      sourceUrl: resolvedSourceUrl,
      collectionMode,
      pageId: _pageId,
      ...actorInput
    } = built;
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
      sourceUrl: resolvedSourceUrl,
      collectionMode,
    };
  }
}
