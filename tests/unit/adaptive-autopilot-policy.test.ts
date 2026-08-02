import { describe, expect, it } from "vitest";
import {
  adaptiveAutopilotApprovalPolicy,
  suggestedAutopilotBusinessType,
} from "@/lib/content-intelligence/autopilot-policy";

describe("adaptive Autopilot policy", () => {
  it("prefills an Autopilot business type from the reviewable model", () => {
    expect(
      suggestedAutopilotBusinessType({ businessModel: "hospitality" }),
    ).toBe("Restaurant");
  });

  it("keeps an unconfirmed classification review-first", () => {
    expect(
      adaptiveAutopilotApprovalPolicy({
        customerConfirmed: false,
        businessModelConfidence: 0.98,
      }),
    ).toMatchObject({ requiresApproval: true });
  });

  it("respects an explicit publishing choice only after confirmation", () => {
    expect(
      adaptiveAutopilotApprovalPolicy({
        customerConfirmed: true,
        businessModelConfidence: 1,
      }),
    ).toEqual({ requiresApproval: false, reason: null });
  });
});
