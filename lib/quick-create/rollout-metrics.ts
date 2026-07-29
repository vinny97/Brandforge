import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function getQuickCreateRolloutMetrics(workspaceId: string) {
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await createSupabaseAdminClient()
    .from("usage_events")
    .select("event_type,metadata")
    .eq("workspace_id", workspaceId)
    .like("event_type", "QUICK_CREATE_%")
    .gte("created_at", since);
  if (error) throw error;
  const events = data ?? [];
  const count = (type: string) =>
    events.filter((event) => event.event_type === type).length;
  const opens = count("QUICK_CREATE_OPENED");
  const results = count("QUICK_CREATE_RESULT_READY");
  const elapsed = events
    .filter((event) => event.event_type === "QUICK_CREATE_RESULT_READY")
    .map((event) =>
      Number((event.metadata as { elapsed_ms?: unknown })?.elapsed_ms),
    )
    .filter((value) => Number.isFinite(value) && value >= 0);
  return {
    opens,
    results,
    completionRate: opens ? Math.round((results / opens) * 100) : 0,
    abandonments: count("QUICK_CREATE_ABANDONED"),
    generationFailures: count("QUICK_CREATE_GENERATION_FAILED"),
    uploadFailures: count("QUICK_CREATE_UPLOAD_FAILED"),
    recommendationOverrides: count("QUICK_CREATE_RECOMMENDATION_OVERRIDDEN"),
    reopens: count("QUICK_CREATE_REOPENED"),
    averageTimeToResultSeconds: elapsed.length
      ? Math.round(
          elapsed.reduce((total, value) => total + value, 0) /
            elapsed.length /
            1000,
        )
      : null,
  };
}
