import { describe, expect, it } from "vitest";
import { resolveProductionBeta } from "@/lib/creatives/production-beta";
describe("production beta", () => {
  it("requires explicit workspace eligibility and approval by default", () =>
    expect(
      resolveProductionBeta({
        workspaceId: "internal",
        allowedWorkspaceIds: ["internal"],
        riverflowConfigured: true,
        openAiConfigured: true,
        aiVisualAutopilotAllowed: false,
      }),
    ).toEqual({
      enabled: true,
      primaryProvider: "riverflow",
      fallbackProvider: "openai",
      approvalRequired: true,
      reason: "BETA_ENABLED",
    }));
  it("does not silently activate without Riverflow", () =>
    expect(
      resolveProductionBeta({
        workspaceId: "internal",
        allowedWorkspaceIds: ["internal"],
        riverflowConfigured: false,
        openAiConfigured: true,
        aiVisualAutopilotAllowed: false,
      }).reason,
    ).toBe("RIVERFLOW_NOT_CONFIGURED"));
});
