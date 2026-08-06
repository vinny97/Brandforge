import "server-only";

import { getFirecrawlCompetitorApiKey } from "@/lib/config/features";

const API_BASE = "https://api.firecrawl.dev/v2";

export type FirecrawlWebSearchResult = {
  title: string;
  description: string;
  url: string;
  position: number;
};

export type FirecrawlSearchResponse = {
  results: FirecrawlWebSearchResult[];
  creditsUsed?: number;
};

/**
 * Firecrawl v2 web search — title/description/URL only (no full page scrape).
 * Uses FIRECRAWL_API_KEY_2 (competitor pool), not the website-scan key.
 * @see https://api.firecrawl.dev/v2/search
 */
export async function searchFirecrawlWeb(input: {
  query: string;
  limit?: number;
  location?: string;
  country?: string;
  apiKey?: string;
  fetcher?: typeof fetch;
}): Promise<FirecrawlSearchResponse> {
  const apiKey = input.apiKey ?? getFirecrawlCompetitorApiKey();
  if (!apiKey?.trim()) {
    throw new Error(
      "FIRECRAWL_API_KEY_2 is not configured for competitor discovery.",
    );
  }
  const fetcher = input.fetcher ?? fetch;
  const limit = Math.min(20, Math.max(1, input.limit ?? 12));

  const body: Record<string, unknown> = {
    query: input.query,
    limit,
    sources: ["web"],
    ignoreInvalidURLs: true,
  };
  if (input.location?.trim()) body.location = input.location.trim();
  if (input.country?.trim()) body.country = input.country.trim().toUpperCase();

  const response = await fetcher(`${API_BASE}/search`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    signal: AbortSignal.timeout(35_000),
    body: JSON.stringify(body),
  });

  const payload = (await response.json()) as {
    success?: boolean;
    error?: string;
    data?: {
      web?: Array<{
        title?: string;
        description?: string;
        url?: string;
      }>;
      creditsUsed?: number;
    };
    // Some responses nest results at top-level web
    web?: Array<{ title?: string; description?: string; url?: string }>;
    creditsUsed?: number;
  };

  if (!response.ok) {
    throw new Error(
      payload.error ||
        `Firecrawl search failed with HTTP ${response.status}.`,
    );
  }

  const web =
    payload.data?.web ??
    payload.web ??
    (Array.isArray((payload as { data?: unknown }).data)
      ? ((payload as { data: Array<{ title?: string; description?: string; url?: string }> }).data)
      : []);

  const results: FirecrawlWebSearchResult[] = (web ?? [])
    .map((item, index) => ({
      title: String(item.title ?? "").trim(),
      description: String(item.description ?? "").trim(),
      url: String(item.url ?? "").trim(),
      position: index + 1,
    }))
    .filter((item) => item.url.startsWith("http"));

  return {
    results,
    creditsUsed:
      payload.data?.creditsUsed ?? payload.creditsUsed ?? undefined,
  };
}
