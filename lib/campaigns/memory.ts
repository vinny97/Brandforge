import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { CampaignMemoryType } from "@/lib/campaigns/memory-contract";

const memoryLifetimeDays = 90;

function defaultExpiry() {
  return new Date(
    Date.now() + memoryLifetimeDays * 24 * 60 * 60 * 1000,
  ).toISOString();
}

/**
 * Upserts the latest compact signal for a Campaign/channel. It deliberately
 * does not preserve an unbounded event history: activity, posts, and slots do
 * that already.
 */
export async function upsertCampaignMemory(input: {
  workspaceId: string;
  brandId: string;
  campaignId: string;
  campaignChannelId: string | null;
  memoryType: CampaignMemoryType;
  content: string;
  value: Record<string, unknown>;
  fingerprint: string;
  sourceActivityEventId: string | null;
  sourceSocialPostId: string | null;
  sourceExecutionSlotId: string | null;
  expiresAt?: string | null;
}) {
  const { error } = await createSupabaseAdminClient()
    .from("campaign_memory")
    .upsert(
      {
        workspace_id: input.workspaceId,
        brand_id: input.brandId,
        campaign_id: input.campaignId,
        campaign_channel_id: input.campaignChannelId,
        memory_type: input.memoryType,
        content: input.content.slice(0, 2_000),
        value: input.value,
        fingerprint: input.fingerprint,
        source_activity_event_id: input.sourceActivityEventId,
        source_social_post_id: input.sourceSocialPostId,
        source_execution_slot_id: input.sourceExecutionSlotId,
        expires_at: input.expiresAt ?? defaultExpiry(),
      },
      { onConflict: "campaign_id,memory_type,fingerprint" },
    );
  if (error) throw error;
}

export async function listCurrentCampaignMemory(campaignId: string) {
  const { data, error } = await createSupabaseAdminClient()
    .from("campaign_memory")
    .select("*")
    .eq("campaign_id", campaignId)
    .or(`expires_at.is.null,expires_at.gte.${new Date().toISOString()}`)
    .order("updated_at", { ascending: false });
  if (error) throw error;
  return data ?? [];
}
