import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { getServerEnvironment } from "@/lib/config/env";
import { isInstagramHarvestEnabled } from "@/lib/config/features";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { syncInstagramProfilePosts } from "@/lib/instagram/collector";

export type DailyInstagramHarvestProfileResult = {
  profileId: string;
  workspaceId: string;
  brandId: string;
  handle: string;
  ok: boolean;
  postsFetched?: number;
  postsUpserted?: number;
  postsAnalysed?: number;
  templatesCreated?: number;
  error?: string;
};

export type DailyInstagramHarvestResult = {
  enabled: boolean;
  profiles: number;
  profilesSucceeded: number;
  profilesFailed: number;
  postsFetched: number;
  postsUpserted: number;
  postsAnalysed: number;
  templatesCreated: number;
  results: DailyInstagramHarvestProfileResult[];
  errors: string[];
};

/**
 * Daily cron entry point. Syncs every ACTIVE tracked Instagram profile,
 * newest-synced first, with per-profile failure isolation.
 */
export async function runDailyInstagramHarvest(options?: {
  database?: SupabaseClient;
  limit?: number;
  workspaceId?: string;
  brandId?: string;
  handle?: string;
  count?: number;
  analysisCount?: number;
  templateLimit?: number;
}): Promise<DailyInstagramHarvestResult> {
  const empty: DailyInstagramHarvestResult = {
    enabled: false,
    profiles: 0,
    profilesSucceeded: 0,
    profilesFailed: 0,
    postsFetched: 0,
    postsUpserted: 0,
    postsAnalysed: 0,
    templatesCreated: 0,
    results: [],
    errors: [],
  };
  if (!isInstagramHarvestEnabled()) return empty;

  const database = options?.database ?? createSupabaseAdminClient();
  const env = getServerEnvironment();
  const limit = Math.max(1, Math.min(options?.limit ?? 10, 100));

  let query = database
    .from("instagram_profiles")
    .select("id,workspace_id,brand_id,handle")
    .eq("status", "ACTIVE")
    .order("last_synced_at", { ascending: true, nullsFirst: true })
    .limit(limit);
  if (options?.workspaceId) query = query.eq("workspace_id", options.workspaceId);
  if (options?.brandId) query = query.eq("brand_id", options.brandId);
  if (options?.handle) {
    query = query.eq("handle", options.handle.replace(/^@/, "").trim().toLowerCase());
  }

  const { data: profiles, error } = await query;
  if (error) {
    return { ...empty, enabled: true, errors: [error.message] };
  }

  const results: DailyInstagramHarvestProfileResult[] = [];
  const errors: string[] = [];
  let profilesSucceeded = 0;
  let profilesFailed = 0;
  let postsFetched = 0;
  let postsUpserted = 0;
  let postsAnalysed = 0;
  let templatesCreated = 0;

  for (const profile of profiles ?? []) {
    const profileId = String(profile.id);
    const handle = String(profile.handle);
    try {
      const result = await syncInstagramProfilePosts({
        database,
        workspaceId: String(profile.workspace_id),
        brandId: String(profile.brand_id),
        handle,
        count: options?.count ?? env.INSTAGRAM_HARVEST_COUNT,
        analysisCount:
          options?.analysisCount ?? env.INSTAGRAM_STYLE_ANALYSIS_POSTS,
        templateLimit:
          options?.templateLimit ?? env.INSTAGRAM_DERIVED_TEMPLATE_LIMIT,
        timeoutMs: env.INSTAGRAM_HARVEST_TIMEOUT_MS,
        mode: "DAILY",
      });
      profilesSucceeded += 1;
      postsFetched += result.postsFetched;
      postsUpserted += result.postsUpserted;
      postsAnalysed += result.postsAnalysed;
      templatesCreated += result.templatesCreated;
      results.push({
        profileId,
        workspaceId: String(profile.workspace_id),
        brandId: String(profile.brand_id),
        handle,
        ok: true,
        postsFetched: result.postsFetched,
        postsUpserted: result.postsUpserted,
        postsAnalysed: result.postsAnalysed,
        templatesCreated: result.templatesCreated,
      });
    } catch (syncError) {
      profilesFailed += 1;
      const message =
        syncError instanceof Error ? syncError.message.slice(0, 300) : "Sync failed";
      errors.push(`@${handle}: ${message}`);
      results.push({
        profileId,
        workspaceId: String(profile.workspace_id),
        brandId: String(profile.brand_id),
        handle,
        ok: false,
        error: message,
      });
    }
  }

  return {
    enabled: true,
    profiles: (profiles ?? []).length,
    profilesSucceeded,
    profilesFailed,
    postsFetched,
    postsUpserted,
    postsAnalysed,
    templatesCreated,
    results,
    errors,
  };
}
