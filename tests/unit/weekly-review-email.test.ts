import { expect, it, vi } from "vitest";
import {
  notifyWeeklyReviewOwners,
  readyReviewSlot,
} from "@/lib/email/weekly-review";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { sendWeeklyReviewEmail } from "@/lib/email/resend";
vi.mock("@/lib/supabase/admin", () => ({ createSupabaseAdminClient: vi.fn() }));
vi.mock("@/lib/email/resend", () => ({ sendWeeklyReviewEmail: vi.fn() }));
const slot = {
  status: "NEEDS_APPROVAL",
  social_post_id: "post",
  brand_id: "brand",
  campaign_id: "campaign",
  scheduled_for: "2026-12-23T12:00:00Z",
};
it("waits for all expected posts and requires a reviewable post", () => {
  for (const status of ["PROPOSED", "GENERATING", "BLOCKED", "FAILED"])
    expect(readyReviewSlot([slot, { ...slot, status }])).toBeNull();
  expect(readyReviewSlot([{ ...slot, social_post_id: null }])).toBeNull();
  expect(readyReviewSlot([{ ...slot, status: "SCHEDULED" }])).toBeNull();
});
it("delivers a Sunday batch to an owner by default, retries failed sends and suppresses repeated reminders", async () => {
  let delivered = false;
  let preference: { email_enabled: boolean } | null = { email_enabled: false };
  const db = {
    from: (table: string) => {
      const query = {
        select: () => query,
        eq: vi.fn(() => query),
        order: () => query,
        gte: () => query,
        lt: async () => ({ data: [slot], count: 1 }),
        range: async () => {
          expect(table).toBe("workspace_members");
          expect(query.eq).toHaveBeenCalledWith("role", "OWNER");
          expect(query.eq).toHaveBeenCalledWith("status", "ACTIVE");
          return { data: [{ workspace_id: "workspace", user_id: "owner" }] };
        },
        maybeSingle: async () => {
          if (table === "user_notification_preferences") {
            expect(query.eq).toHaveBeenCalledWith("workspace_id", "workspace");
            expect(query.eq).toHaveBeenCalledWith("user_id", "owner");
            expect(query.eq).toHaveBeenCalledWith(
              "notification_type",
              "APPROVAL_REQUESTS",
            );
            return { data: preference };
          }
          expect(table).toBe("campaign_activity_events");
          return { data: delivered ? { id: "receipt" } : null };
        },
        upsert: async () => {
          delivered = true;
          return { error: null };
        },
      };
      return query;
    },
    auth: {
      admin: {
        getUserById: async () => ({
          data: {
            user: {
              email: "owner@example.com",
              email_confirmed_at: "confirmed",
            },
          },
        }),
      },
    },
  };
  vi.mocked(createSupabaseAdminClient).mockReturnValue(
    db as unknown as ReturnType<typeof createSupabaseAdminClient>,
  );
  vi.mocked(sendWeeklyReviewEmail).mockRejectedValueOnce(
    new Error("temporary outage"),
  );
  const run = () =>
    notifyWeeklyReviewOwners(
      "https://brandforge.example",
      new Date("2026-12-20T08:00:00Z"),
    );
  expect(await run()).toEqual({ sent: 0, failed: 0 });
  expect(sendWeeklyReviewEmail).not.toHaveBeenCalled();
  preference = null;
  expect(await run()).toEqual({ sent: 0, failed: 1 });
  expect(await run()).toEqual({ sent: 1, failed: 0 });
  preference = { email_enabled: true };
  expect(await run()).toEqual({ sent: 0, failed: 0 });
  expect(sendWeeklyReviewEmail).toHaveBeenCalledWith(
    expect.objectContaining({
      week: "2026-12-21",
      email: "owner@example.com",
      url: "https://brandforge.example/app/weekly-review?week=2026-12-21&workspace=workspace",
    }),
  );
  expect(sendWeeklyReviewEmail).toHaveBeenCalledTimes(2);
});
