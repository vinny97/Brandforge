import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(__dirname, "../..");
const read = (file: string) => fs.readFileSync(path.join(root, file), "utf8");

describe("Campaign context in calendar and library", () => {
  it("reads the existing Campaign and channel links with each social post", () => {
    const query = read("lib/content/post-query.ts");

    expect(query).toContain("campaign_id,campaign_channel_id");
    expect(query).toContain("campaigns(id,name,status)");
    // The relation is FK-disambiguated so Supabase resolves the right join.
    expect(query).toContain(
      "campaign_channels!social_posts_campaign_channel_id_fkey(provider)",
    );
    expect(query).toContain("campaignName: campaign?.name ?? null");
    // Match the fallback chain itself (the `provider:` key may sit on its own
    // line depending on formatting).
    expect(query).toContain(
      "campaignChannel?.provider ?? connection?.provider ?? \"INSTAGRAM\"",
    );
  });

  it("uses the shared Campaign context in both operational post views", () => {
    const calendar = read("app/app/calendar/page.tsx");
    const library = read("app/app/library/page.tsx");
    const context = read("components/campaigns/campaign-context.tsx");

    expect(calendar).toContain("CampaignContext");
    expect(calendar).toContain("linked={false}");
    expect(calendar).toContain("from campaign ${post.campaignName}");
    expect(library).toContain("CampaignContext");
    expect(library).toContain("campaignStatus={post.campaignStatus}");
    expect(library).toContain('TWITTER: "X"');
    expect(context).toContain("href={`/app/campaigns/${campaignId}`}");
  });
});
