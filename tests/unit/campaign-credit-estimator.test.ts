import { describe, expect, it } from "vitest";
import { estimateCampaignCredits } from "@/lib/campaigns/credit-estimator";

describe("Campaign credit estimates", () => {
  it("uses the central ledger cost for supported static content", () => {
    const estimate = estimateCampaignCredits({
      currentBalance: 40,
      monthlyCreditCap: 30,
      channels: [{ provider: "INSTAGRAM", format: "IMAGE", postsPerWeek: 3 }],
    });
    expect(estimate.channels[0]).toMatchObject({
      action: "SINGLE_IMAGE_POST",
      creditsPerItem: 2,
      weeklyCredits: 6,
      monthlyCredits: 27,
    });
    expect(estimate).toMatchObject({
      monthlyCredits: 27,
      fitsBalance: true,
      fitsCampaignCap: true,
    });
  });

  it("does not invent a cost for unsupported formats", () => {
    const estimate = estimateCampaignCredits({
      currentBalance: 10,
      channels: [
        { provider: "YOUTUBE", format: "GENERATED_AI_VIDEO", postsPerWeek: 1 },
      ],
    });
    expect(estimate.unpricedChannels).toHaveLength(1);
    expect(estimate.monthlyCredits).toBe(0);
  });
});
