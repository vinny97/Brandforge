import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { reviewWeek } from "./review-week";

export async function weeklySlots(workspace: string) {
  const db = createSupabaseAdminClient();
  const { data: settings, error: settingsError } = await db
    .from("workspaces")
    .select("default_timezone")
    .eq("id", workspace)
    .single();
  if (settingsError) throw settingsError;
  const zone = settings.default_timezone ?? "Europe/London";
  const week = reviewWeek(new Date(), zone);
  const { data, error } = await db
    .from("campaign_execution_slots")
    .select(
      "id,status,skip_reason,blocked_reason,metadata,scheduled_for,social_post_id,campaign_id,campaign_channel_id,format",
    )
    .eq("workspace_id", workspace)
    .eq("effective_publishing_mode", "APPROVAL")
    .or(
      `and(scheduled_for.gte.${week.start},scheduled_for.lt.${week.end}),and(scheduled_for.lt.${week.start},status.eq.NEEDS_APPROVAL),and(status.eq.SKIPPED,skip_reason.eq.Saved in weekly review)`,
    )
    .neq("status", "CANCELLED")
    .order("scheduled_for");
  if (error) throw error;
  const slots = (data ?? []).filter(
    (slot) =>
      slot.status !== "SKIPPED" ||
      slot.skip_reason === "Saved in weekly review",
  );
  const ready = slots.filter(
    (s) => s.status === "NEEDS_APPROVAL" && s.social_post_id,
  ).length;
  const waiting = slots.filter(
    (s) =>
      !["SKIPPED", "PUBLISHED", "SCHEDULED", "NEEDS_APPROVAL"].includes(
        s.status,
      ),
  );
  return { slots, zone, week, ready, waiting };
}
