/**
 * Firecrawl /v2/monitor client for customer website page monitoring.
 */

import "server-only";

const API_BASE = "https://api.firecrawl.dev/v2";

export type CreateFirecrawlMonitorInput = {
  name: string;
  urls: string[];
  scheduleText?: string;
  goal: string;
  webhookUrl: string;
  webhookSecret: string;
  metadata?: Record<string, string>;
  apiKey: string;
  fetcher?: typeof fetch;
};

export type CreateFirecrawlMonitorResult = {
  id: string;
  status?: string;
  estimatedCreditsPerMonth?: number | null;
  nextRunAt?: string | null;
  raw: Record<string, unknown>;
};

export async function createFirecrawlPageMonitor(
  input: CreateFirecrawlMonitorInput,
): Promise<CreateFirecrawlMonitorResult> {
  const fetcher = input.fetcher ?? fetch;
  const body = {
    name: input.name.slice(0, 120),
    schedule: {
      text: input.scheduleText ?? "daily",
      timezone: "UTC",
    },
    goal: input.goal,
    judgeEnabled: true,
    targets: [
      {
        type: "scrape",
        urls: input.urls.slice(0, 8),
        scrapeOptions: {
          formats: ["markdown"],
          onlyMainContent: true,
          blockAds: true,
        },
      },
    ],
    webhook: {
      url: input.webhookUrl,
      headers: {
        Authorization: `Bearer ${input.webhookSecret}`,
      },
      metadata: {
        environment: process.env.NODE_ENV ?? "production",
        ...(input.metadata ?? {}),
      },
      events: ["monitor.page", "monitor.check.completed"],
    },
    retentionDays: 30,
  };

  const response = await fetcher(`${API_BASE}/monitor`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${input.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(45_000),
  });

  const payload = (await response.json().catch(() => null)) as {
    success?: boolean;
    data?: Record<string, unknown>;
    error?: string;
  } | null;

  if (!response.ok || !payload?.success || !payload.data) {
    throw new Error(
      payload?.error ||
        `Firecrawl monitor create failed (${response.status})`,
    );
  }

  const data = payload.data;
  const id = typeof data.id === "string" ? data.id : "";
  if (!id) throw new Error("Firecrawl monitor response missing id.");

  return {
    id,
    status: typeof data.status === "string" ? data.status : undefined,
    estimatedCreditsPerMonth:
      typeof data.estimatedCreditsPerMonth === "number"
        ? data.estimatedCreditsPerMonth
        : null,
    nextRunAt:
      typeof data.nextRunAt === "string" ? data.nextRunAt : null,
    raw: data,
  };
}

export async function deleteFirecrawlMonitor(input: {
  monitorId: string;
  apiKey: string;
  fetcher?: typeof fetch;
}) {
  const fetcher = input.fetcher ?? fetch;
  const response = await fetcher(
    `${API_BASE}/monitor/${encodeURIComponent(input.monitorId)}`,
    {
      method: "DELETE",
      headers: { Authorization: `Bearer ${input.apiKey}` },
      signal: AbortSignal.timeout(20_000),
    },
  );
  if (!response.ok && response.status !== 404) {
    throw new Error(`Firecrawl monitor delete failed (${response.status})`);
  }
}

export type CreateFirecrawlSearchMonitorInput = {
  name: string;
  queries: string[];
  goal: string;
  scheduleText?: string;
  searchWindow?: "5m" | "15m" | "1h" | "6h" | "24h" | "7d";
  maxResults?: number;
  webhookUrl: string;
  webhookSecret: string;
  metadata?: Record<string, string>;
  apiKey: string;
  fetcher?: typeof fetch;
};

/** Entire web-scale search monitor (Phase 6 external opportunities). */
export async function createFirecrawlSearchMonitor(
  input: CreateFirecrawlSearchMonitorInput,
): Promise<CreateFirecrawlMonitorResult> {
  const fetcher = input.fetcher ?? fetch;
  const body = {
    name: input.name.slice(0, 120),
    schedule: {
      text: input.scheduleText ?? "daily",
      timezone: "UTC",
    },
    goal: input.goal,
    judgeEnabled: true,
    targets: [
      {
        type: "search",
        queries: input.queries.slice(0, 4),
        searchWindow: input.searchWindow ?? "24h",
        maxResults: Math.min(20, Math.max(1, input.maxResults ?? 8)),
      },
    ],
    webhook: {
      url: input.webhookUrl,
      headers: {
        Authorization: `Bearer ${input.webhookSecret}`,
      },
      metadata: {
        environment: process.env.NODE_ENV ?? "production",
        monitorKind: "external_search",
        ...(input.metadata ?? {}),
      },
      events: ["monitor.page", "monitor.check.completed"],
    },
    retentionDays: 30,
  };

  const response = await fetcher(`${API_BASE}/monitor`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${input.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(45_000),
  });

  const payload = (await response.json().catch(() => null)) as {
    success?: boolean;
    data?: Record<string, unknown>;
    error?: string;
  } | null;

  if (!response.ok || !payload?.success || !payload.data) {
    throw new Error(
      payload?.error ||
        `Firecrawl search monitor create failed (${response.status})`,
    );
  }

  const data = payload.data;
  const id = typeof data.id === "string" ? data.id : "";
  if (!id) throw new Error("Firecrawl search monitor response missing id.");

  return {
    id,
    status: typeof data.status === "string" ? data.status : undefined,
    estimatedCreditsPerMonth:
      typeof data.estimatedCreditsPerMonth === "number"
        ? data.estimatedCreditsPerMonth
        : null,
    nextRunAt: typeof data.nextRunAt === "string" ? data.nextRunAt : null,
    raw: data,
  };
}
