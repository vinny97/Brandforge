/**
 * Meta Ad Library page identity helpers.
 *
 * Monitoring must use exact page search (`search_type=page` + `view_all_page_id`).
 * Keyword search is discovery-only and never a substitute for an approved page ID.
 */

export const META_COMPETITOR_COLLECTION_DEFAULTS = {
  countryCode: "ALL",
  activeStatus: "active" as const,
  limitPerSource: 30,
  scrapeAdDetails: true,
  sortBy: "impressions_desc" as const,
};

export type MetaActiveStatus = "active" | "all";

/** Canonical Meta Ad Library URL for one verified advertiser page. */
export function buildMetaLibraryPageUrl(input: {
  pageId: string;
  activeStatus?: MetaActiveStatus;
  countryCode?: string;
}): string {
  const pageId = input.pageId.trim();
  if (!/^\d{5,30}$/.test(pageId))
    throw new Error("A numeric Meta page ID is required.");
  const params = new URLSearchParams({
    active_status: input.activeStatus ?? "active",
    ad_type: "all",
    country: (input.countryCode ?? "ALL").toUpperCase() || "ALL",
    media_type: "all",
    search_type: "page",
    view_all_page_id: pageId,
  });
  return `https://www.facebook.com/ads/library/?${params.toString()}`;
}

/**
 * Extracts a Meta/Facebook page ID from Ad Library or profile URLs so sources
 * can collect without requiring the customer to paste the raw ID.
 */
export function extractMetaPageId(input: {
  pageId?: string | null;
  libraryUrl?: string | null;
  pageUrl?: string | null;
}): string | undefined {
  const explicit = input.pageId?.trim();
  if (explicit && /^\d{5,30}$/.test(explicit)) return explicit;

  for (const raw of [input.libraryUrl, input.pageUrl, explicit]) {
    if (!raw?.trim()) continue;
    const value = raw.trim();
    if (/^\d{5,30}$/.test(value)) return value;
    try {
      const url = new URL(value);
      const host = url.hostname.toLowerCase();
      if (
        !host.includes("facebook.com") &&
        !host.includes("fb.com") &&
        !host.includes("instagram.com")
      )
        continue;

      const candidates = [
        url.searchParams.get("view_all_page_id"),
        url.searchParams.get("page_id"),
        url.searchParams.get("id"),
      ];
      for (const candidate of candidates) {
        if (candidate && /^\d{5,30}$/.test(candidate)) return candidate;
      }

      // /people/Name/123456789/ or /pages/Name/123456789
      const pathMatch = url.pathname.match(
        /\/(?:pages|people)\/[^/]+\/(\d{5,30})(?:\/|$)/i,
      );
      if (pathMatch?.[1]) return pathMatch[1];
    } catch {
      // Fall through for non-URL text.
    }
  }
  return undefined;
}

export function isMetaAdLibraryUrl(value?: string | null) {
  if (!value) return false;
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    return (
      (host.includes("facebook.com") || host.includes("fb.com")) &&
      url.pathname.toLowerCase().includes("/ads/library")
    );
  } catch {
    return false;
  }
}

/** True when the URL is page-scoped monitoring (not a keyword search). */
export function isPageSpecificLibraryUrl(value?: string | null) {
  if (!value) return false;
  try {
    const url = new URL(value);
    const pageId = url.searchParams.get("view_all_page_id");
    return (
      isMetaAdLibraryUrl(value) &&
      url.searchParams.get("search_type") === "page" &&
      Boolean(pageId && /^\d{5,30}$/.test(pageId))
    );
  } catch {
    return false;
  }
}

/** True when a URL is a broad keyword Ad Library search (unsafe for monitoring). */
export function isKeywordLibrarySearchUrl(value?: string | null) {
  if (!value) return false;
  try {
    const url = new URL(value);
    const searchType = url.searchParams.get("search_type") ?? "";
    return (
      isMetaAdLibraryUrl(value) &&
      (searchType.includes("keyword") ||
        (url.searchParams.has("q") && !url.searchParams.get("view_all_page_id")))
    );
  } catch {
    return false;
  }
}

/** Pull numeric page ID from a raw Apify/Meta ad record when present. */
export function extractAdvertiserPageIdFromRaw(
  raw: unknown,
): string | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const ad = raw as Record<string, unknown>;
  const candidates = [
    ad.pageId,
    ad.page_id,
    ad.advertiserPageId,
    ad.advertiser_page_id,
    ad.facebookPageId,
    ad.facebook_page_id,
    typeof ad.pageInfo === "object" && ad.pageInfo
      ? (ad.pageInfo as Record<string, unknown>).id
      : undefined,
    typeof ad.snapshot === "object" && ad.snapshot
      ? (ad.snapshot as Record<string, unknown>).page_id
      : undefined,
  ];
  for (const candidate of candidates) {
    if (typeof candidate === "string" && /^\d{5,30}$/.test(candidate.trim()))
      return candidate.trim();
    if (typeof candidate === "number" && Number.isFinite(candidate)) {
      const asText = String(Math.trunc(candidate));
      if (/^\d{5,30}$/.test(asText)) return asText;
    }
  }
  // Some actors embed the page id only in the library URL.
  for (const key of ["adUrl", "ad_url", "url", "libraryUrl", "library_url"]) {
    const value = ad[key];
    if (typeof value === "string") {
      const fromUrl = extractMetaPageId({ libraryUrl: value, pageUrl: value });
      if (fromUrl) return fromUrl;
    }
  }
  return undefined;
}

export type MetaAdSourceValidation = {
  valid: boolean;
  exactPageIdMatch: boolean;
  pageNameMatch: boolean;
  domainMatch?: boolean;
  confidenceScore: number;
  rejectionReasons: string[];
};

function namesSimilar(left?: string | null, right?: string | null) {
  if (!left || !right) return false;
  const a = left.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const b = right.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.includes(b) || b.includes(a)) return true;
  const aTokens = new Set(a.split(" ").filter((token) => token.length > 2));
  const bTokens = b.split(" ").filter((token) => token.length > 2);
  if (!aTokens.size || !bTokens.length) return false;
  const overlap = bTokens.filter((token) => aTokens.has(token)).length;
  return overlap / Math.max(aTokens.size, bTokens.length) >= 0.5;
}

/**
 * Validates a provider ad against an approved competitor page before storage.
 * Even page-specific scrapes can return unexpected advertisers.
 */
export function validateMetaAdAgainstApprovedPage(input: {
  expectedPageId: string;
  expectedPageName?: string | null;
  expectedDomain?: string | null;
  advertiserPageId?: string | null;
  advertiserName?: string | null;
  advertiserPageName?: string | null;
  sourceUrl?: string | null;
  destinationUrl?: string | null;
}): MetaAdSourceValidation {
  const rejectionReasons: string[] = [];
  const expectedPageId = input.expectedPageId.trim();
  const advertiserPageId = input.advertiserPageId?.trim();
  const sourcePageId = extractMetaPageId({
    libraryUrl: input.sourceUrl,
    pageUrl: input.sourceUrl,
  });

  const exactPageIdMatch = Boolean(
    advertiserPageId &&
      /^\d{5,30}$/.test(advertiserPageId) &&
      advertiserPageId === expectedPageId,
  );
  const sourceUrlPageMatch = sourcePageId === expectedPageId;
  const pageNameMatch =
    namesSimilar(input.expectedPageName, input.advertiserPageName) ||
    namesSimilar(input.expectedPageName, input.advertiserName);

  let domainMatch: boolean | undefined;
  if (input.expectedDomain && input.destinationUrl) {
    try {
      const host = new URL(input.destinationUrl).hostname
        .toLowerCase()
        .replace(/^www\./, "");
      const expected = input.expectedDomain
        .toLowerCase()
        .replace(/^www\./, "")
        .replace(/^https?:\/\//, "")
        .split("/")[0]!;
      domainMatch = host === expected || host.endsWith(`.${expected}`);
    } catch {
      domainMatch = false;
    }
  }

  if (advertiserPageId && !exactPageIdMatch) {
    rejectionReasons.push(
      "Advertiser page ID does not match the approved Meta page.",
    );
  }
  if (!advertiserPageId && !sourceUrlPageMatch && !pageNameMatch) {
    rejectionReasons.push(
      "Could not confirm this ad belongs to the approved Meta page.",
    );
  }
  if (
    input.expectedPageName &&
    (input.advertiserPageName || input.advertiserName) &&
    !pageNameMatch &&
    !exactPageIdMatch &&
    !sourceUrlPageMatch
  ) {
    rejectionReasons.push(
      "Advertiser name does not match the verified business.",
    );
  }

  // Hard reject when provider returns a different numeric page id.
  const hardReject = Boolean(advertiserPageId && !exactPageIdMatch);

  let confidenceScore = 0;
  if (exactPageIdMatch) confidenceScore += 0.7;
  else if (sourceUrlPageMatch) confidenceScore += 0.55;
  if (pageNameMatch) confidenceScore += 0.2;
  if (domainMatch) confidenceScore += 0.1;
  confidenceScore = Math.min(1, confidenceScore);

  const valid =
    !hardReject &&
    (exactPageIdMatch ||
      sourceUrlPageMatch ||
      (pageNameMatch && confidenceScore >= 0.55));

  return {
    valid,
    exactPageIdMatch,
    pageNameMatch,
    domainMatch,
    confidenceScore,
    rejectionReasons: valid ? [] : rejectionReasons,
  };
}

/** Gate used before persisting competitor ads. */
export function isMetaAdAcceptedForPage(
  validation: MetaAdSourceValidation,
): boolean {
  return validation.valid;
}
