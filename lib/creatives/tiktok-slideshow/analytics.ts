import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function getSlideshowSourceMetrics(workspaceId: string) {
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await createSupabaseAdminClient()
    .from("usage_events")
    .select("event_type,metadata")
    .eq("workspace_id", workspaceId)
    .like("event_type", "slideshow.%")
    .gte("created_at", since);
  if (error) throw error;
  const events = data ?? [];
  const count = (eventType: string) =>
    events.filter((event) => event.event_type === eventType).length;
  const selected = [
    "slideshow.real_asset_selected",
    "slideshow.website_asset_selected",
    "slideshow.stock_asset_selected",
    "slideshow.ai_asset_selected",
    "slideshow.structured_visual_selected",
  ].reduce((total, eventType) => total + count(eventType), 0);
  return {
    plans: count("slideshow.source_plan_created"),
    selected,
    realAssets: count("slideshow.real_asset_selected"),
    websiteAssets: count("slideshow.website_asset_selected"),
    stockAssets: count("slideshow.stock_asset_selected"),
    aiAssets: count("slideshow.ai_asset_selected"),
    structuredVisuals: count("slideshow.structured_visual_selected"),
    replacements: count("slideshow.source_replaced"),
    assetRequests: count("slideshow.asset_request_shown"),
    replacementRate: selected
      ? Math.round((count("slideshow.source_replaced") / selected) * 100)
      : 0,
  };
}
