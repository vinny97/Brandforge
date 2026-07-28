import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { campaignChannelInputSchema } from "@/lib/campaigns/channel-contract";

const migration = readFileSync(
  new URL(
    "../../supabase/migrations/202607280002_campaign_channels_foundation.sql",
    import.meta.url,
  ),
  "utf8",
);

describe("campaign_channels foundation", () => {
  it("persists one scoped channel strategy for each campaign and platform", () => {
    expect(migration).toContain("create table public.campaign_channels");
    expect(migration).toContain("unique (campaign_id, provider)");
    expect(migration).toContain("campaign_channels_campaign_scope_fk");
    expect(migration).toContain("campaign_channels_connection_scope_fk");
    expect(migration).toContain("enable row level security");
  });

  it("validates channel strategy at the server boundary", () => {
    expect(
      campaignChannelInputSchema.safeParse({
        provider: "INSTAGRAM",
        requestedPublishingMode: "APPROVAL",
        formats: ["IMAGE"],
        cadence: {
          postsPerWeek: 3,
          daysOfWeek: [1, 3, 5],
          localTimes: ["09:00"],
        },
      }).success,
    ).toBe(true);
    expect(
      campaignChannelInputSchema.safeParse({
        provider: "PINTEREST",
        requestedPublishingMode: "AUTOPILOT",
        formats: ["IMAGE"],
        cadence: {},
      }).success,
    ).toBe(false);
  });
});
