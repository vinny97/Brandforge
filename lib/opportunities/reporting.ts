import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function getOpportunityReport(workspaceId: string, days = 30) {
  const database = createSupabaseAdminClient();
  const since = new Date(Date.now() - days * 86_400_000).toISOString();
  const [{ count: discoveredCount, error: discoveredError }, { data: events, error: eventsError }] =
    await Promise.all([
      database
        .from("opportunities")
        .select("id,brands!inner(workspace_id)", { count: "exact", head: true })
        .eq("brands.workspace_id", workspaceId)
        .gte("created_at", since),
      database
        .from("usage_events")
        .select("event_type,metadata")
        .eq("workspace_id", workspaceId)
        .like("event_type", "OPPORTUNITY_%")
        .gte("created_at", since),
    ]);
  if (discoveredError) throw discoveredError;
  if (eventsError) throw eventsError;
  const count = (eventType: string) =>
    (events ?? []).filter((event) => event.event_type === eventType).length;
  const completed = new Set(
    (events ?? [])
      .filter((event) =>
        ["OPPORTUNITY_SCHEDULED", "OPPORTUNITY_PUBLISHED"].includes(
          event.event_type,
        ),
      )
      .map((event) => String((event.metadata as { opportunity_id?: string }).opportunity_id ?? ""))
      .filter(Boolean),
  );
  return {
    periodDays: days,
    discovered: discoveredCount ?? 0,
    created: count("OPPORTUNITY_GENERATED"),
    dismissed:
      count("OPPORTUNITY_DISMISSED") + count("OPPORTUNITY_DISMISS_FOREVER"),
    scheduledOrPublished: completed.size,
  };
}
