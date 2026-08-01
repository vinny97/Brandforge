import { describe, expect, it } from "vitest";
import {
  recommendedConnectedChannels,
  suggestedOpportunityPostingTime,
} from "@/lib/opportunities/presentation";
import type { Opportunity } from "@/lib/opportunities/types";

const opportunity = {
  recommendedFormats: ["INSTAGRAM_POST", "FACEBOOK", "LINKEDIN"],
  metadata: { startsAt: "2026-08-01T18:00:00.000Z" },
} as Pick<Opportunity, "recommendedFormats" | "metadata">;

describe("Opportunity presentation", () => {
  it("only returns recommended channels that are actively connected", () => {
    expect(recommendedConnectedChannels(opportunity, ["INSTAGRAM", "TIKTOK"])).toEqual([
      "INSTAGRAM",
    ]);
  });

  it("suggests posting before a dated opportunity", () => {
    const result = suggestedOpportunityPostingTime({
      opportunity: opportunity as Opportunity,
      defaultPostTime: "09:00",
      timezone: "Europe/London",
      now: new Date("2026-08-01T10:00:00.000Z"),
    });
    expect(result.toISOString()).toBe("2026-08-01T15:00:00.000Z");
  });
});
