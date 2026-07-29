import { describe, expect, it } from "vitest";
import { onboardingAllowsDashboard } from "@/lib/onboarding/state";

describe("deep business scan handoff", () => {
  it("never blocks dashboard access while enrichment continues", () => {
    expect(onboardingAllowsDashboard("CORE_COMPLETE")).toBe(true);
    expect(onboardingAllowsDashboard("DEEP_SCAN_RUNNING")).toBe(true);
  });
});
