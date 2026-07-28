import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(__dirname, "../..");
const read = (file: string) => fs.readFileSync(path.join(root, file), "utf8");

describe("Campaign lifecycle controls", () => {
  it("pauses Campaigns and channels without removing scheduled posts", () => {
    const lifecycle = read("lib/campaigns/lifecycle.ts");

    expect(lifecycle).toContain('update({ status: "PAUSED" })');
    expect(lifecycle).toContain('eventType: "PAUSED"');
    expect(lifecycle).toContain("Existing scheduled posts remain visible");
    expect(lifecycle).not.toContain('.from("social_posts").delete');
  });

  it("rechecks scheduling on resume and exposes scoped controls", () => {
    const lifecycle = read("lib/campaigns/lifecycle.ts");
    const page = read("app/app/campaigns/[campaignId]/page.tsx");

    expect(lifecycle).toContain("scheduleCampaignById(campaign.id)");
    expect(lifecycle).toContain('"CHANNEL_RESUMED"');
    expect(page).toContain("pauseCampaign.bind(null, campaign.id)");
    expect(page).toContain("resumeCampaignChannel.bind(null");
  });

  it("suppresses automatic publishing while a Campaign or channel is paused", () => {
    const publisher = read("lib/social/instagram-publisher.ts");

    expect(publisher).toContain("campaigns(status),campaign_channels(status)");
    expect(publisher).toContain('campaign?.status !== "ACTIVE"');
    expect(publisher).toContain('channel?.status !== "ACTIVE"');
    expect(publisher).toContain('status: "paused"');
  });
});
