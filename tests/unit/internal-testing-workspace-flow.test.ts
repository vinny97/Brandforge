import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

function source(path: string) {
  return readFileSync(new URL(path, import.meta.url), "utf8");
}

describe("internal testing workspace flow", () => {
  it("persists and validates the active workspace for every normal app page", () => {
    const access = source("../../lib/auth/workspace-access.ts");
    const action = source("../../app/actions/workspaces.ts");

    expect(access).toContain(
      'ACTIVE_WORKSPACE_COOKIE = "brandforge_active_workspace"',
    );
    expect(access).toContain("cookies()).get");
    expect(access).toContain('.eq("workspace_id", selectedWorkspaceId)');
    expect(action).toContain("requireWorkspaceAccess(user.id, workspaceId)");
    expect(action).toContain("requireInternalTestWorkspaceAccess");
    expect(action).toContain("setCurrentWorkspace(workspaceId)");
  });

  it("selects a newly created test workspace before normal onboarding starts", () => {
    const action = source("../../app/actions/internal-testing.ts");

    expect(action).toContain("await setCurrentWorkspace(workspaceId)");
    expect(action).toContain("/app/onboarding?brandId=");
    expect(action).toContain("enterInternalTestWorkspace");
    expect(action).toContain('destination === "assets"');
    expect(action).toContain('destination === "create"');
  });

  it("keeps testing navigation inside the normal application shell", () => {
    const shell = source("../../components/brandforge/app-shell.tsx");
    const navigation = source("../../components/brandforge/app-navigation.tsx");
    const testingPage = source("../../app/admin/testing/page.tsx");
    const workspacePage = source(
      "../../app/admin/testing/[testWorkspaceId]/page.tsx",
    );

    expect(shell).toContain("<WorkspaceSwitcher");
    expect(navigation).toContain('href: "/app/testing"');
    expect(testingPage).not.toContain('href="/admin/testing');
    expect(workspacePage).not.toContain("href={`/admin/testing");
    expect(workspacePage).toContain("Use as customer");
    expect(workspacePage).toContain("Open the real customer setup.");
    expect(workspacePage).toContain("Use the normal customer composer.");
  });

  it("gives each internal test workspace 100 simulated credits", () => {
    const billing = source("../../lib/internal-testing/billing.ts");
    const customerBilling = source("../../lib/billing/credits.ts");
    const layout = source("../../app/app/layout.tsx");

    expect(billing).toContain("INTERNAL_TEST_CREDIT_ALLOWANCE = 100");
    expect(billing).toContain("INTERNAL_TEST_CREDITS_EXHAUSTED");
    expect(customerBilling).toContain("getSimulatedCreditBalanceForWorkspace");
    expect(layout).toContain("!currentTestWorkspace");
    expect(layout).toContain("getSimulatedCreditBalance");
  });

  it("returns the useful website failure reason without logging a full error object", () => {
    const analyzer = source("../../lib/websites/safe-analyzer.ts");
    const onboarding = source("../../app/actions/onboarding.ts");

    expect(analyzer).toContain("warnings[0]");
    expect(onboarding).toContain(
      "Website analysis could not read enough public content",
    );
    expect(onboarding).not.toContain(
      'console.error("Website analysis failed", { brandId, analysisError })',
    );
  });
});
