import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  businessIntelligenceRollout,
  isBusinessIntelligenceMvpEnabled,
} from "@/lib/config/features";

/** Returns true only for the configured, customer-safe rollout audience. */
export async function isBusinessIntelligenceAvailableForWorkspace(
  database: SupabaseClient,
  workspaceId: string,
) {
  if (!isBusinessIntelligenceMvpEnabled()) return false;
  const rollout = businessIntelligenceRollout();
  if (rollout === "all") return true;
  if (rollout !== "internal") return false;
  const { data, error } = await database
    .from("internal_test_workspaces")
    .select("id")
    .eq("workspace_id", workspaceId)
    .eq("status", "ACTIVE")
    .maybeSingle();
  if (error) throw error;
  return Boolean(data);
}
