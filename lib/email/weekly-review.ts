import "server-only";
import { createHash } from "node:crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { relationOne } from "@/lib/supabase/relations";
import { nextReviewWeek, reviewWeek } from "@/lib/campaigns/review-week";
import { sendWeeklyReviewEmail } from "./resend";

type Slot = {
  status: string;
  social_post_id: string | null;
  brand_id: string;
  campaign_id: string;
};

export function readyReviewSlot(slots: Slot[]) {
  const active = slots.filter(
    (s) => !["SKIPPED", "CANCELLED"].includes(s.status),
  );
  if (
    active.some(
      (s) =>
        !(s.status === "NEEDS_APPROVAL" && s.social_post_id) &&
        !["SCHEDULED", "PUBLISHED"].includes(s.status),
    )
  )
    return null;
  return active.find((s) => s.status === "NEEDS_APPROVAL") ?? null;
}

async function notifyOwner(
  db: ReturnType<typeof createSupabaseAdminClient>,
  workspaceId: string,
  userId: string,
  appUrl: string,
  now: Date,
  zone: string,
) {
  const preference = await db
    .from("user_notification_preferences")
    .select("email_enabled")
    .eq("workspace_id", workspaceId)
    .eq("user_id", userId)
    .eq("notification_type", "APPROVAL_REQUESTS")
    .maybeSingle();
  if (preference.error) throw preference.error;
  if (preference.data?.email_enabled === false) return 0;
  const upcoming = nextReviewWeek(now, zone);
  const current = reviewWeek(now, zone);
  let sent = 0;
  for (const week of current.key === upcoming.key
    ? [upcoming]
    : [current, upcoming]) {
    if (await notifyWeek(db, workspaceId, userId, appUrl, now, week)) sent++;
  }
  return sent;
}

async function notifyWeek(
  db: ReturnType<typeof createSupabaseAdminClient>,
  workspaceId: string,
  userId: string,
  appUrl: string,
  now: Date,
  week: ReturnType<typeof reviewWeek>,
) {
  const key = `weekly-review:${workspaceId}:${week.key}:${userId}`;
  // The activity primary key and provider idempotency key are stable across retries and workers.
  const receipt = createHash("sha256").update(key).digest("hex").slice(0, 32);
  const previous = await db
    .from("campaign_activity_events")
    .select("id")
    .eq("id", receipt)
    .maybeSingle();
  if (previous.error) throw previous.error;
  if (previous.data) return;
  const batch = await db
    .from("campaign_execution_slots")
    .select("scheduled_for,status,social_post_id,brand_id,campaign_id", {
      count: "exact",
    })
    .eq("workspace_id", workspaceId)
    .eq("effective_publishing_mode", "APPROVAL")
    .gte("scheduled_for", week.start)
    .lt("scheduled_for", week.end);
  if (batch.error) throw batch.error;
  if (batch.count !== batch.data.length)
    throw new Error("Incomplete weekly batch query");
  const slot = readyReviewSlot(
    batch.data.filter(
      (row) =>
        row.status !== "NEEDS_APPROVAL" ||
        Date.parse(row.scheduled_for) > now.getTime(),
    ),
  );
  if (!slot) return;
  const { data, error } = await db.auth.admin.getUserById(userId);
  if (error) throw error;
  if (!data.user.email || !data.user.email_confirmed_at) return;
  const url = new URL("/app/weekly-review", appUrl);
  url.searchParams.set("week", week.key);
  url.searchParams.set("workspace", workspaceId);
  await sendWeeklyReviewEmail({
    email: data.user.email,
    workspaceId,
    recipientId: userId,
    week: week.key,
    url: url.href,
  });
  const recorded = await db.from("campaign_activity_events").upsert(
    {
      id: receipt,
      workspace_id: workspaceId,
      brand_id: slot.brand_id,
      campaign_id: slot.campaign_id,
      event_type: "WEEKLY_REVIEW_EMAIL_SENT",
      message: "Weekly review email sent.",
      metadata: { week: week.key, recipientId: userId },
    },
    { onConflict: "id", ignoreDuplicates: true },
  );
  if (recorded.error) throw recorded.error;
  return true;
}

export async function notifyWeeklyReviewOwners(
  appUrl: string,
  now = new Date(),
) {
  const db = createSupabaseAdminClient();
  let sent = 0,
    failed = 0;
  for (let offset = 0; ; offset += 100) {
    const result = await db
      .from("workspace_members")
      .select("workspace_id,user_id,workspaces(default_timezone)")
      .eq("role", "OWNER")
      .eq("status", "ACTIVE")
      .order("id")
      .range(offset, offset + 99);
    if (result.error) throw result.error;
    for (const row of result.data) {
      try {
        sent += await notifyOwner(
          db,
          row.workspace_id,
          row.user_id,
          appUrl,
          now,
          relationOne(row.workspaces)?.default_timezone ?? "Europe/London",
        );
      } catch {
        failed++;
        console.error(
          "Weekly review email delivery failed for workspace",
          row.workspace_id,
        );
      }
    }
    if (result.data.length < 100) break;
  }
  return { sent, failed };
}
