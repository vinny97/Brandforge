import type { SupabaseClient } from "@supabase/supabase-js";

const retryableStatuses = new Set([408, 425, 429, 500, 502, 503, 504]);

export async function fetchJson<T>(
  url: URL | string,
  init?: RequestInit,
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12_000);
    try {
      const response = await fetch(url, { ...init, signal: controller.signal });
      if (!response.ok) {
        const error = new Error(`Provider returned HTTP ${response.status}.`);
        if (!retryableStatuses.has(response.status)) throw error;
        lastError = error;
      } else {
        return (await response.json()) as T;
      }
    } catch (error) {
      lastError = error;
      if (
        error instanceof Error &&
        !["AbortError", "TypeError"].includes(error.name)
      )
        throw error;
    } finally {
      clearTimeout(timeout);
    }
    if (attempt < 2)
      await new Promise((resolve) => setTimeout(resolve, 250 * 2 ** attempt));
  }
  throw lastError instanceof Error
    ? lastError
    : new Error("Context provider request failed.");
}

export async function latestSuccessfulSync(
  database: SupabaseClient,
  provider: string,
  scopeKey: string,
) {
  const { data, error } = await database
    .from("context_sync_logs")
    .select("completed_at")
    .eq("provider", provider)
    .eq("scope_key", scopeKey)
    .eq("status", "SUCCEEDED")
    .order("completed_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data?.completed_at ? new Date(data.completed_at) : null;
}

export async function claimSync(
  database: SupabaseClient,
  provider: string,
  scopeKey: string,
) {
  const { data, error } = await database.rpc("try_claim_context_sync", {
    provider_name: provider,
    requested_scope: scopeKey,
    stale_after_minutes: 30,
  });
  if (error) throw error;
  return (data as string | null) ?? null;
}

export async function finishSync(
  database: SupabaseClient,
  logId: string,
  input: {
    status: "SUCCEEDED" | "FAILED" | "SKIPPED";
    recordsProcessed?: number;
    error?: unknown;
    metadata?: Record<string, unknown>;
  },
) {
  const errorMessage =
    input.error instanceof Error
      ? input.error.message
      : input.error
        ? String(input.error)
        : null;
  const { error } = await database
    .from("context_sync_logs")
    .update({
      status: input.status,
      completed_at: new Date().toISOString(),
      records_processed: input.recordsProcessed ?? 0,
      error_message: errorMessage?.slice(0, 1000) ?? null,
      metadata: input.metadata ?? {},
    })
    .eq("id", logId);
  if (error) throw error;
}

export function isFresh(lastRun: Date | null, maximumAgeMs: number) {
  return Boolean(lastRun && Date.now() - lastRun.getTime() < maximumAgeMs);
}
