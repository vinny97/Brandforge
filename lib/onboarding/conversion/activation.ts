import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { formatDateKey, zonedDateTimeToUtc } from "@/lib/content/scheduling";

/**
 * After premium previews pass, seed the content calendar with suggested
 * schedule slots for rendered free posts (approval-required, never auto-publish).
 */
export async function seedOnboardingActivationCalendar(input: {
  database: SupabaseClient;
  workspaceId: string;
  brandId: string;
  userId: string;
  timezone?: string;
}) {
  const timezone = input.timezone ?? "Europe/London";
  const { data: batch } = await input.database
    .from("onboarding_preview_batches")
    .select("id")
    .eq("brand_id", input.brandId)
    .eq("version", 1)
    .maybeSingle();
  if (!batch) return { seeded: 0 };

  const { data: freeItems } = await input.database
    .from("onboarding_preview_items")
    .select(
      "id,project_id,platform,headline,caption,cta,recommended_day,access_state,generation_status",
    )
    .eq("batch_id", batch.id)
    .in("access_state", ["FREE_PREVIEW", "UNLOCKED"])
    .not("project_id", "is", null);

  const { data: connection } = await input.database
    .from("social_connections")
    .select("id,provider")
    .eq("workspace_id", input.workspaceId)
    .eq("status", "ACTIVE")
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const { data: settings } = await input.database
    .from("workspace_settings")
    .select("timezone,approval_required")
    .eq("workspace_id", input.workspaceId)
    .maybeSingle();
  const tz = settings?.timezone ?? timezone;
  const approvalRequired = settings?.approval_required !== false;

  let seeded = 0;
  const now = new Date();

  for (const item of freeItems ?? []) {
    if (!item.project_id) continue;
    const { data: existing } = await input.database
      .from("social_posts")
      .select("id")
      .eq("project_id", item.project_id)
      .not("status", "eq", "CANCELLED")
      .limit(1)
      .maybeSingle();
    if (existing) continue;

    const { data: version } = await input.database
      .from("creative_versions")
      .select("id,caption,headline,call_to_action")
      .eq("project_id", item.project_id)
      .order("version_number", { ascending: false })
      .limit(1)
      .maybeSingle();

    const dayOffset = Math.max(0, (item.recommended_day ?? seeded + 1) - 1);
    const slot = new Date(now);
    slot.setUTCDate(slot.getUTCDate() + dayOffset);
    // Suggest 09:30 local via naive ISO date + time string for zoned helper.
    const localDate = formatDateKey(slot, tz);
    let scheduledFor: string | null = null;
    try {
      const utc = zonedDateTimeToUtc(`${localDate}T09:30`, tz);
      scheduledFor =
        utc instanceof Date ? utc.toISOString() : String(utc);
    } catch {
      scheduledFor = new Date(
        Date.now() + dayOffset * 24 * 60 * 60 * 1000,
      ).toISOString();
    }

    const status = connection
      ? approvalRequired
        ? "NEEDS_APPROVAL"
        : "SCHEDULED"
      : "DRAFT";

    const { error } = await input.database.from("social_posts").insert({
      workspace_id: input.workspaceId,
      project_id: item.project_id,
      version_id: version?.id ?? null,
      connection_id: connection?.id ?? null,
      status,
      caption:
        version?.caption ??
        item.caption ??
        item.headline ??
        "Your BrandForge onboarding post",
      hashtags: [],
      scheduled_for: scheduledFor,
      is_autopilot: false,
      created_by_user_id: input.userId,
    });
    if (!error) seeded += 1;
  }

  await input.database.from("onboarding_analytics_events").insert({
    workspace_id: input.workspaceId,
    brand_id: input.brandId,
    event_name: "activation_calendar_seeded",
    metadata: { seeded, batch_id: batch.id },
  });

  return { seeded };
}

/**
 * Count planned (not fully rendered) ideas for honest upgrade / home copy.
 */
export async function countPlannedOnboardingIdeas(
  database: SupabaseClient,
  brandId: string,
) {
  const { count, error } = await database
    .from("onboarding_planned_concepts")
    .select("id", { count: "exact", head: true })
    .eq("brand_id", brandId)
    .in("status", ["PLANNED", "SELECTED_FOR_RENDER"]);
  if (error) return 0;
  return count ?? 0;
}
