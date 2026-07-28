import { describe, expect, it } from "vitest";
import {
  CampaignTransitionError,
  transitionCampaign,
  transitionCampaignItem,
} from "@/lib/campaigns/transitions";

describe("Campaign transitions", () => {
  it("allows the existing campaign planning lifecycle", () => {
    expect(transitionCampaign("DRAFT", "PLANNING")).toBe("PLANNING");
    expect(transitionCampaign("PLANNING", "REVIEW")).toBe("REVIEW");
    expect(transitionCampaign("REVIEW", "APPROVED")).toBe("APPROVED");
    expect(transitionCampaign("APPROVED", "ACTIVE")).toBe("ACTIVE");
  });

  it("rejects illegal campaign transitions", () => {
    expect(() => transitionCampaign("DRAFT", "ACTIVE")).toThrow(
      CampaignTransitionError,
    );
  });

  it("tracks campaign-item generation through legal states", () => {
    expect(transitionCampaignItem("PLANNED", "GENERATING")).toBe("GENERATING");
    expect(transitionCampaignItem("GENERATING", "READY")).toBe("READY");
    expect(() => transitionCampaignItem("READY", "PLANNED")).toThrow(
      CampaignTransitionError,
    );
  });
});
