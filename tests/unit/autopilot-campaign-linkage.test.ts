import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  new URL(
    "../../supabase/migrations/202607280004_legacy_autopilot_campaign_linkage.sql",
    import.meta.url,
  ),
  "utf8",
);

describe("legacy Autopilot Campaign linkage", () => {
  it("backfills one Campaign and channel representation without removing legacy records", () => {
    expect(migration).toContain("legacy_autopilot_plan_id");
    expect(migration).toContain("add column if not exists campaign_id");
    expect(migration).toContain(
      "on conflict (campaign_id, provider) do nothing",
    );
    expect(migration).toContain("where c.legacy_autopilot_plan_id = p.id");
  });

  it("preserves scheduled legacy posts and safely downgrades unavailable publishers", () => {
    expect(migration).toContain("update public.social_posts sp");
    expect(migration).toContain("pp.provider = 'INSTAGRAM'");
    expect(migration).toContain("Legacy Autopilot publishing is draft-only");
  });
});
