import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
const page = readFileSync(new URL("../../app/app/autopilot/page.tsx", import.meta.url), "utf8");
const adapter = readFileSync(new URL("../../lib/autopilot/campaign-adapter.ts", import.meta.url), "utf8");
describe("Campaign Autopilot UI", () => {
  it("uses Campaigns as the flagged Autopilot source of truth", () => {
    expect(page).toContain("isUnifiedCampaignsDomainEnabled");
    expect(page).toContain("getCampaignAutopilotForBrand");
    expect(adapter).toContain("campaign_execution_slots");
    expect(adapter).toContain("campaign_activity_events");
  });
});
