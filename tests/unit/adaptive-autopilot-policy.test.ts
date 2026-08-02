import { describe, expect, it } from "vitest";
import {
  adaptiveAutopilotApprovalPolicy,
  suggestedAutopilotBusinessType,
} from "@/lib/content-intelligence/autopilot-policy";
import { readFileSync } from "node:fs";

function source(path: string) {
  return readFileSync(new URL(path, import.meta.url), "utf8");
}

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

  it("shows the evidence-based suggestion and review-first policy in setup", () => {
    const setup = source("../../app/app/autopilot/setup/page.tsx");

    expect(setup).toContain("Suggested from your website");
    expect(setup).toContain("Review every post is required for now.");
    expect(setup).toContain("disabled={approvalPolicy?.requiresApproval}");
  });
});
