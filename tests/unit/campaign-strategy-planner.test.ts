import { describe, expect, it } from "vitest";
import { MockCreativeIntelligenceProvider } from "@/lib/brandforge/mock-provider";
import { planCampaignStrategy } from "@/lib/campaigns/strategy-planner";

describe("Campaign strategy planner", () => {
  it("uses the structured planner but applies publishing capability in code", async () => {
    const plan = await planCampaignStrategy(
      {
        goal: "Reach our first 100 customers",
        brandContext: "Confirmed brand facts only.",
        channels: [
          {
            provider: "INSTAGRAM",
            requestedMode: "AUTOPILOT",
            connection: { status: "ACTIVE", publisherAvailable: true },
          },
          {
            provider: "FACEBOOK",
            requestedMode: "AUTOPILOT",
            connection: { status: "ACTIVE", publisherAvailable: false },
          },
        ],
      },
      new MockCreativeIntelligenceProvider(),
    );

    expect(plan.channels[0].effectiveMode).toBe("AUTOPILOT");
    expect(plan.channels[1].effectiveMode).toBe("DRAFT");
    expect(plan.channels[1].capability.code).toBe(
      "AUTOPILOT_PUBLISHER_UNAVAILABLE",
    );
    expect(plan.promptMetadata.provider).toBeTruthy();
  });
});
