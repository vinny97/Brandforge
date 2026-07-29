import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(path, "utf8");
const rollout = read("lib/quick-create/rollout.ts");
const layout = read("app/app/layout.tsx");
const actions = read("app/actions/quick-create.ts");
const provider = read("components/quick-create/quick-create-provider.tsx");
const metrics = read("lib/quick-create/rollout-metrics.ts");
const dashboard = read("app/admin/testing/[testWorkspaceId]/page.tsx");

describe("Quick Create Q7 internal rollout", () => {
  it("enables the full capability only in active, publishing-disabled test workspaces", () => {
    expect(rollout).toContain('workspace.status === "ACTIVE"');
    expect(rollout).toContain('workspace.billing_mode === "INTERNAL_TEST"');
    expect(rollout).toContain("workspace.publishing_disabled");
    expect(layout).toContain("quickCreateInternalRollout ||");
    expect(actions).toContain("isQuickCreateCapabilityAvailable");
  });

  it("keeps every server-side capability behind the rollout policy", () => {
    expect(actions).toContain("requireQuickCreateCapability");
    expect(actions).toContain("isQuickCreateInlineMediaEnabled()");
    expect(actions).toContain("isQuickCreateProposalEnabled()");
    expect(actions).toContain("isQuickCreateResultsEnabled()");
    expect(actions).toContain("isQuickCreateFollowUpEnabled()");
  });

  it.each([
    "QUICK_CREATE_OPENED",
    "QUICK_CREATE_REOPENED",
    "QUICK_CREATE_ABANDONED",
    "QUICK_CREATE_UPLOAD_FAILED",
    "QUICK_CREATE_GENERATION_FAILED",
    "QUICK_CREATE_RESULT_READY",
    "QUICK_CREATE_RECOMMENDATION_OVERRIDDEN",
  ])("records the %s rollout signal", (eventType) => {
    expect(actions).toContain(eventType);
    expect(provider).toContain(eventType);
  });

  it("measures time to first result without storing customer prompts", () => {
    expect(provider).toContain("elapsed_ms");
    expect(metrics).toContain("averageTimeToResultSeconds");
    expect(actions).not.toContain("metadata: { prompt");
  });

  it("shows the rollout signals inside the internal test workspace", () => {
    expect(dashboard).toContain("Quick Create rollout");
    expect(dashboard).toContain("completionRate");
    expect(dashboard).toContain("Abandonments");
    expect(dashboard).toContain("Generation failures");
    expect(dashboard).toContain("Upload failures");
    expect(dashboard).toContain("Recommendation overrides");
    expect(dashboard).toContain("Average first result");
  });
});
