import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { reviewWeek, selectedReviewWeek, weeklyBatchKey } from "./review-week";

export async function weeklySlots(workspace: string, requestedWeek?: string) {
  const db = createSupabaseAdminClient();
  const { data: settings, error: settingsError } = await db
    .from("workspaces")
    .select("default_timezone")
    .eq("id", workspace)
    .single();
  if (settingsError) throw settingsError;
  const zone = settings.default_timezone ?? "Europe/London";
  const now = new Date();
  const week = selectedReviewWeek(requestedWeek, zone) ?? reviewWeek(now, zone);
  const { data, error } = await db
    .from("campaign_execution_slots")
    .select(
      "id,workspace_id,brand_id,campaign_id,campaign_channel_id,status,skip_reason,blocked_reason,metadata,scheduled_for,social_post_id,format",
    )
    .eq("workspace_id", workspace)
    .eq("effective_publishing_mode", "APPROVAL")
    .or(
      `and(scheduled_for.gte.${week.start},scheduled_for.lt.${week.end}),and(scheduled_for.lt.${week.start},status.eq.NEEDS_APPROVAL),and(status.eq.SKIPPED,skip_reason.eq.Saved in weekly review)`,
    )
    .neq("status", "CANCELLED")
    .order("scheduled_for");
  if (error) throw error;
  const slots = (data ?? [])
    .filter(
      (slot) =>
        slot.status !== "SKIPPED" ||
        slot.skip_reason === "Saved in weekly review",
    )
    .map((slot) => ({
      ...slot,
      batchKey: weeklyBatchKey(workspace, slot.brand_id, week.key),
    }));
  const readySlots = slots.filter(
    (slot) => slot.status === "NEEDS_APPROVAL" && slot.social_post_id,
  );
  const overdueReady = readySlots.filter(
    (slot) => Date.parse(slot.scheduled_for) <= now.getTime() ||
      Date.parse(slot.scheduled_for) < Date.parse(week.start),
  ).length;
  const savedSlots = slots.filter(
    (slot) =>
      slot.status === "SKIPPED" &&
      slot.skip_reason === "Saved in weekly review",
  );
  const failedSlots = slots.filter((slot) =>
    ["FAILED", "BLOCKED"].includes(slot.status),
  );
  const scheduledSlots = slots.filter(
    (slot) => slot.status === "SCHEDULED",
  );
  const publishedSlots = slots.filter(
    (slot) => slot.status === "PUBLISHED",
  );
  const preparingSlots = slots.filter(
    (slot) =>
      !readySlots.includes(slot) &&
      !savedSlots.includes(slot) &&
      !failedSlots.includes(slot) &&
      !scheduledSlots.includes(slot) &&
      !publishedSlots.includes(slot),
  );
  const waiting = [...preparingSlots, ...failedSlots];

  let hasActiveCampaigns = false;
  if (!slots.length) {
    const { count, error: campaignError } = await db
      .from("campaigns")
      .select("id", { count: "exact", head: true })
      .eq("workspace_id", workspace)
      .eq("status", "ACTIVE");
    if (campaignError) throw campaignError;
    hasActiveCampaigns = (count ?? 0) > 0;
  }

  return {
    slots,
    zone,
    week,
    ready: readySlots.length,
    readyThisWeek: readySlots.length - overdueReady,
    overdueReady,
    waiting,
    preparing: preparingSlots,
    failed: failedSlots,
    saved: savedSlots.length,
    scheduled: scheduledSlots.length,
    published: publishedSlots.length,
    total: slots.length,
    hasActiveCampaigns,
  };
}
