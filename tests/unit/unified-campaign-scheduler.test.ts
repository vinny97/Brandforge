import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { formatDateKey } from "@/lib/content/scheduling";
import { planRecurringSlotCandidates } from "@/lib/campaigns/schedule-planner";

const scheduler = readFileSync(
  new URL("../../lib/campaigns/scheduler.ts", import.meta.url),
  "utf8",
);
const migration = readFileSync(
  new URL(
    "../../supabase/migrations/202607280008_unified_campaign_scheduler.sql",
    import.meta.url,
  ),
  "utf8",
);

describe("unified Campaign scheduler", () => {
  it("respects cadence, local timezone, and an occupied connected account", () => {
    const plan = planRecurringSlotCandidates({
      cadence: { postsPerWeek: 2, daysOfWeek: [1, 3], localTimes: ["09:00"] },
      timezone: "Europe/London",
      now: new Date("2026-07-19T12:00:00.000Z"),
      accountOccupied: ["2026-07-20T08:00:00.000Z"],
      existing: [],
    });
    expect(plan.candidates).toHaveLength(3);
    expect(
      plan.candidates.map((candidate) =>
        formatDateKey(candidate.scheduledFor, "Europe/London"),
      ),
    ).not.toContain("2026-07-20");
    expect(plan.candidates[0].scheduledFor.toISOString()).toBe(
      "2026-07-22T08:00:00.000Z",
    );
  });

  it("preserves moved and skipped slot identities instead of recreating them", () => {
    const plan = planRecurringSlotCandidates({
      cadence: { postsPerWeek: 1, daysOfWeek: [3] },
      timezone: "Europe/London",
      now: new Date("2026-07-19T12:00:00.000Z"),
      accountOccupied: [],
      existing: [
        {
          scheduledFor: "2026-07-22T08:00:00.000Z",
          localScheduleKey: "recurring:2026-07-22T09:00",
          status: "SKIPPED",
        },
        {
          scheduledFor: "2026-07-29T11:00:00.000Z",
          localScheduleKey: "recurring:2026-07-29T12:00",
          status: "PROPOSED",
          userModifiedAt: "2026-07-21T09:00:00.000Z",
        },
      ],
    });
    expect(
      plan.candidates.every(
        (item) => item.localScheduleKey !== "recurring:2026-07-22T09:00",
      ),
    ).toBe(true);
    expect(plan.candidates).toHaveLength(0);
  });

  it("uses capability checks, slot uniqueness, priorities, and never creates calendar posts", () => {
    expect(migration).toContain("scheduling_priority");
    expect(migration).toContain("campaign_execution_slots_connection_day_idx");
    expect(migration).toContain("set_campaign_execution_slot_schedule_scope");
    expect(scheduler).toContain("resolvePublishingCapability");
    expect(scheduler).toContain(
      'order("scheduling_priority", { ascending: false })',
    );
    expect(scheduler).toContain("ignoreDuplicates: true");
    expect(scheduler).toContain("user_modified_at");
    expect(scheduler).toContain('status === "ACTIVE"');
    expect(scheduler).not.toContain('.from("social_posts").insert');
    expect(scheduler).not.toContain("generation_jobs");
  });
});
