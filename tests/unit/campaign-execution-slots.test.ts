import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  campaignExecutionSlotKey,
  executionSlotInputSchema,
} from "@/lib/campaigns/execution-slot-contract";

const migration = readFileSync(
  new URL(
    "../../supabase/migrations/202607280003_campaign_execution_slots.sql",
    import.meta.url,
  ),
  "utf8",
);

describe("Campaign execution slots", () => {
  it("has one stable key for a channel, local slot and revision", () => {
    const input = {
      campaignChannelId: "11111111-1111-4111-8111-111111111111",
      localScheduleKey: "2026-08-03:09:00:Europe/London",
      slotRevision: 2,
    };
    expect(campaignExecutionSlotKey(input)).toBe(
      "campaign-slot:11111111-1111-4111-8111-111111111111:2026-08-03:09:00:Europe/London:r2",
    );
    expect(
      executionSlotInputSchema.safeParse({
        ...input,
        scheduledFor: "2026-08-03T08:00:00.000Z",
        format: "IMAGE",
        effectivePublishingMode: "APPROVAL",
      }).success,
    ).toBe(true);
  });

  it("keeps the slot model scoped, idempotent and linked to existing operations", () => {
    expect(migration).toContain("create table public.campaign_execution_slots");
    expect(migration).toContain(
      "unique (campaign_channel_id, local_schedule_key, slot_revision)",
    );
    expect(migration).toContain("campaign_execution_slots_channel_scope_fk");
    expect(migration).toContain("social_post_id uuid unique");
    expect(migration).toContain("enable row level security");
  });
});
