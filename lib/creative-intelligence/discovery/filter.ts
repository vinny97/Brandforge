import {
  isBlockedCompetitorDomain,
  isBlockedCompetitorUrl,
  looksLikeDirectoryOrListicle,
  normalizeDomain,
} from "./blocklist";
import type { FilteredSearchHit, FirecrawlSearchHit } from "./types";

export type FilterReasonCounts = Record<string, number>;

export type FilterSearchResultsOutput = {
  kept: FilteredSearchHit[];
  filterReasons: FilterReasonCounts;
};

function bump(reasons: FilterReasonCounts, key: string) {
  reasons[key] = (reasons[key] ?? 0) + 1;
}

/**
 * Rule-based filter before AI ranking. Never invents competitors.
 */
export function filterSearchResults(input: {
  hits: FirecrawlSearchHit[];
  ownDomain?: string | null;
  ownName?: string | null;
}): FilterSearchResultsOutput {
  const reasons: FilterReasonCounts = {};
  const ownDomain = normalizeDomain(input.ownDomain);
  const ownName = input.ownName?.trim().toLowerCase() ?? "";
  const seenDomains = new Set<string>();
  const seenNames = new Set<string>();
  const kept: FilteredSearchHit[] = [];

  for (const hit of input.hits) {
    if (!hit.url?.trim()) {
      bump(reasons, "missing_url");
      continue;
    }
    if (isBlockedCompetitorUrl(hit.url)) {
      bump(reasons, "blocked_url");
      continue;
    }
    const domain = normalizeDomain(hit.url);
    if (!domain) {
      bump(reasons, "invalid_domain");
      continue;
    }
    if (isBlockedCompetitorDomain(domain)) {
      bump(reasons, "blocked_domain");
      continue;
    }
    if (ownDomain && (domain === ownDomain || domain.endsWith(`.${ownDomain}`))) {
      bump(reasons, "own_domain");
      continue;
    }
    if (seenDomains.has(domain)) {
      bump(reasons, "duplicate_domain");
      continue;
    }
    const nameKey = (hit.title || domain).trim().toLowerCase();
    if (ownName && nameKey && (nameKey === ownName || nameKey.includes(ownName))) {
      bump(reasons, "own_name");
      continue;
    }
    if (nameKey && seenNames.has(nameKey)) {
      bump(reasons, "duplicate_name");
      continue;
    }
    if (
      looksLikeDirectoryOrListicle({
        title: hit.title,
        description: hit.description,
        url: hit.url,
      })
    ) {
      bump(reasons, "directory_or_listicle");
      continue;
    }

    seenDomains.add(domain);
    if (nameKey) seenNames.add(nameKey);
    kept.push({
      ...hit,
      domain,
    });
  }

  return { kept, filterReasons: reasons };
}
