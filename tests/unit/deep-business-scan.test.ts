import { describe, expect, it } from "vitest";
import { onboardingAllowsDashboard } from "@/lib/onboarding/state";
import { businessResearchPageBudgets } from "@/lib/business-research/contracts";

describe("deep business scan handoff", () => {
  it("never blocks dashboard access while enrichment continues", () => {
    expect(onboardingAllowsDashboard("CORE_COMPLETE")).toBe(true);
    expect(onboardingAllowsDashboard("DEEP_SCAN_RUNNING")).toBe(true);
  });

  it("keeps background enrichment within a bounded page budget", () => {
    expect(businessResearchPageBudgets.DEEP_SCAN.default).toBe(10);
    expect(businessResearchPageBudgets.DEEP_SCAN.maximum).toBeLessThanOrEqual(
      20,
    );
  });
});
