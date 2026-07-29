import { describe, expect, it } from "vitest";
import {
  onboardingAllowsDashboard,
  onboardingRouteFor,
  type WorkspaceOnboardingRecord,
} from "@/lib/onboarding/state";

const onboarding: WorkspaceOnboardingRecord = {
  workspace_id: "workspace-1",
  brand_id: "brand-1",
  owner_user_id: "owner-1",
  status: "BASIC_DETAILS",
  core_completed_at: null,
};

describe("workspace onboarding state", () => {
  it("allows the dashboard only after core onboarding", () => {
    expect(onboardingAllowsDashboard("REVIEW_REQUIRED")).toBe(false);
    expect(onboardingAllowsDashboard("CORE_COMPLETE")).toBe(true);
    expect(onboardingAllowsDashboard("DEEP_SCAN_RUNNING")).toBe(true);
  });

  it("routes incomplete owners but never invited members", () => {
    expect(
      onboardingRouteFor({
        featureEnabled: true,
        membershipRole: "OWNER",
        userId: "owner-1",
        onboarding,
      }),
    ).toBe("/app/onboarding?brandId=brand-1");
    expect(
      onboardingRouteFor({
        featureEnabled: true,
        membershipRole: "EDITOR",
        userId: "member-1",
        onboarding,
      }),
    ).toBeNull();
  });

  it("preserves legacy behaviour while the rollout flag is off", () => {
    expect(
      onboardingRouteFor({
        featureEnabled: false,
        membershipRole: "OWNER",
        userId: "owner-1",
        onboarding,
      }),
    ).toBeNull();
  });
});
