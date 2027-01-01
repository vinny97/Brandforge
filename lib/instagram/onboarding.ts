import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { isInstagramHarvestEnabled } from "@/lib/config/features";
import { syncInstagramProfilePosts } from "@/lib/instagram/collector";
import { resolveBrandInstagramProfile } from "@/lib/instagram/resolve-profile";

/**
 * Onboarding entry point: resolves the client's Instagram from their website
 * or stored social records, downloads their last 12 posts, analyses the last
 * 5 for content style, and derives reusable workspace templates. Fail-open so
 * onboarding is never blocked by Instagram/Instaloader availability.
 */
export async function syncOnboardingInstagram(input: {
  database: SupabaseClient;
  workspaceId: string;
  brandId: string;
  websiteUrl?: string | null;
  postLimit?: number;
  analysisLimit?: number;
  templateLimit?: number;
  timeoutMs?: number;
}) {
  if (!isInstagramHarvestEnabled()) return null;
  try {
    const resolved = await resolveBrandInstagramProfile({
      database: input.database,
      workspaceId: input.workspaceId,
      brandId: input.brandId,
      websiteUrl: input.websiteUrl,
    });
    if (!resolved) return null;
    return await syncInstagramProfilePosts({
      database: input.database,
      workspaceId: input.workspaceId,
      brandId: input.brandId,
      handle: resolved.handle,
      profileUrl: resolved.profileUrl,
      count: input.postLimit ?? 12,
      analysisCount: input.analysisLimit ?? 5,
      templateLimit: input.templateLimit,
      mode: "ONBOARDING",
      timeoutMs: input.timeoutMs ?? 60_000,
    });
  } catch (error) {
    console.warn("Onboarding Instagram sync failed", {
      brandId: input.brandId,
      reason: error instanceof Error ? error.message.slice(0, 200) : "UNKNOWN",
    });
    return null;
  }
}
