import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  new URL(
    "../../supabase/migrations/202607280007_campaign_activation.sql",
    import.meta.url,
  ),
  "utf8",
);
const action = readFileSync(
  new URL("../../app/actions/campaign-activation.ts", import.meta.url),
  "utf8",
);

describe("Campaign activation", () => {
  it("uses one idempotent database transaction to validate and materialize preview slots", () => {
    expect(migration).toContain(
      "create or replace function public.activate_campaign_preview",
    );
    expect(migration).toContain("for update");
    expect(migration).toContain("monthly_credit_cap");
    expect(migration).toContain("cc.status = 'BLOCKED'");
    expect(migration).toContain("effective_publishing_mode = 'AUTOPILOT'");
    expect(migration).toContain(
      "on conflict (campaign_channel_id, local_schedule_key, slot_revision) do nothing",
    );
    expect(migration).toContain("campaign_execution_slots");
  });

  it("records activation activity but does not create calendar posts or final media", () => {
    expect(migration).toContain("campaign_activity_events");
    expect(migration).toContain("'ACTIVATED'");
    expect(migration).not.toContain("insert into public.social_posts");
    expect(migration).not.toContain("generation_jobs");
    expect(action).toContain('rpc(\n      "activate_campaign_preview"');
    expect(action).not.toContain("createSocialPost");
  });
});
