import { describe, expect, it } from "vitest";
import {
  onboardingAllowsDashboard,
  onboardingRouteFor,
  onboardingWizardFinished,
  resolvePostAuthDestination,
  safeOnboardingReturnPath,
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
    expect(onboardingAllowsDashboard("PREVIEW_READY")).toBe(true);
    expect(onboardingAllowsDashboard("CORE_COMPLETE")).toBe(true);
    expect(onboardingAllowsDashboard("DEEP_SCAN_QUEUED")).toBe(true);
    expect(onboardingAllowsDashboard("DEEP_SCAN_RUNNING")).toBe(true);
    expect(onboardingWizardFinished("PREVIEW_READY")).toBe(false);
    expect(onboardingWizardFinished("AWAITING_UPGRADE")).toBe(false);
    expect(onboardingWizardFinished("CORE_COMPLETE")).toBe(true);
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

  it("preserves a safe direct-route destination until core onboarding completes", () => {
    expect(
      onboardingRouteFor({
        featureEnabled: true,
        membershipRole: "OWNER",
        userId: "owner-1",
        onboarding,
        requestedPath: "/app/create?from=welcome",
      }),
    ).toBe(
      "/app/onboarding?brandId=brand-1&returnTo=%2Fapp%2Fcreate%3Ffrom%3Dwelcome",
    );
  });

  it("does not create an onboarding redirect loop", () => {
    expect(
      onboardingRouteFor({
        featureEnabled: true,
        membershipRole: "OWNER",
        userId: "owner-1",
        onboarding: { ...onboarding, status: "REVIEW_REQUIRED" },
        requestedPath: "/app/onboarding?brandId=brand-1&step=review",
      }),
    ).toBeNull();
  });

  it("does not redirect the canonical first onboarding URL to itself", () => {
    expect(
      onboardingRouteFor({
        featureEnabled: true,
        membershipRole: "OWNER",
        userId: "owner-1",
        onboarding,
        requestedPath: "/app/onboarding?brandId=brand-1",
      }),
    ).toBeNull();
  });

  it("sends returning owners to their current onboarding step", () => {
    expect(
      onboardingRouteFor({
        featureEnabled: true,
        membershipRole: "OWNER",
        userId: "owner-1",
        onboarding: { ...onboarding, status: "REVIEW_REQUIRED" },
        requestedPath: "/app/onboarding?brandId=brand-1",
      }),
    ).toBe("/app/onboarding?brandId=brand-1&step=review");
  });

  it("keeps a valid in-progress onboarding route intact", () => {
    expect(
      onboardingRouteFor({
        featureEnabled: true,
        membershipRole: "OWNER",
        userId: "owner-1",
        onboarding: { ...onboarding, status: "FAST_SCAN_RUNNING" },
        requestedPath: "/app/onboarding?brandId=brand-1&step=scan&runId=run-1",
      }),
    ).toBeNull();
  });

  it("accepts only safe in-app return destinations", () => {
    expect(safeOnboardingReturnPath("/app/settings/billing?plan=PRO")).toBe(
      "/app/settings/billing?plan=PRO",
    );
    expect(safeOnboardingReturnPath("https://example.com")).toBe("/app");
    expect(safeOnboardingReturnPath("//example.com")).toBe("/app");
    expect(safeOnboardingReturnPath("/login")).toBe("/app");
  });

  it("resolves completed owners to their intended destination", () => {
    expect(
      resolvePostAuthDestination({
        featureEnabled: true,
        membershipRole: "OWNER",
        userId: "owner-1",
        onboarding: {
          ...onboarding,
          status: "CORE_COMPLETE",
          core_completed_at: "2026-07-29T12:00:00Z",
        },
        requestedPath: "/app/settings/billing?plan=PRO",
      }),
    ).toBe("/app/settings/billing?plan=PRO");
  });

  it("does not block subscription while background enrichment is queued", () => {
    expect(
      resolvePostAuthDestination({
        featureEnabled: true,
        membershipRole: "OWNER",
        userId: "owner-1",
        onboarding: {
          ...onboarding,
          status: "DEEP_SCAN_QUEUED",
          core_completed_at: "2026-07-31T14:00:00Z",
        },
        requestedPath:
          "/app/subscribe?returnTo=%2Fapp%3Fwelcome%3Dready%26prepared%3D1",
      }),
    ).toBe(
      "/app/subscribe?returnTo=%2Fapp%3Fwelcome%3Dready%26prepared%3D1",
    );
  });

  it("leaves a stale onboarding URL for its subscription destination once complete", () => {
    expect(
      resolvePostAuthDestination({
        featureEnabled: true,
        membershipRole: "OWNER",
        userId: "owner-1",
        onboarding: {
          ...onboarding,
          status: "COMPLETE",
          core_completed_at: "2026-07-31T13:29:39Z",
        },
        requestedPath:
          "/app/onboarding?brandId=brand-1&returnTo=%2Fapp%2Fsubscribe%3FreturnTo%3D%252Fapp%253Fwelcome%253Dready",
      }),
    ).toBe("/app/subscribe?returnTo=%2Fapp%3Fwelcome%3Dready");
  });

  it("keeps preview and later wizard steps when previews are ready", () => {
    const previewReady = {
      ...onboarding,
      status: "PREVIEW_READY" as const,
    };
    expect(
      resolvePostAuthDestination({
        featureEnabled: true,
        membershipRole: "OWNER",
        userId: "owner-1",
        onboarding: previewReady,
        requestedPath: "/app/onboarding?brandId=brand-1&step=preview",
      }),
    ).toBe("/app/onboarding?brandId=brand-1&step=preview");
    expect(
      resolvePostAuthDestination({
        featureEnabled: true,
        membershipRole: "OWNER",
        userId: "owner-1",
        onboarding: previewReady,
        requestedPath: "/app/onboarding?brandId=brand-1&step=channels",
      }),
    ).toBe("/app/onboarding?brandId=brand-1&step=channels");
    expect(
      resolvePostAuthDestination({
        featureEnabled: true,
        membershipRole: "OWNER",
        userId: "owner-1",
        onboarding: previewReady,
        requestedPath: "/app/onboarding?brandId=brand-1&step=mode",
      }),
    ).toBe("/app/onboarding?brandId=brand-1&step=mode");
    expect(
      resolvePostAuthDestination({
        featureEnabled: true,
        membershipRole: "OWNER",
        userId: "owner-1",
        onboarding: previewReady,
        requestedPath: "/app",
      }),
    ).toBe("/app");
    expect(
      resolvePostAuthDestination({
        featureEnabled: true,
        membershipRole: "OWNER",
        userId: "owner-1",
        onboarding: previewReady,
        requestedPath: "/app/onboarding?brandId=brand-1",
      }),
    ).toBe("/app/onboarding?brandId=brand-1&step=preview");
  });

  it("keeps normal routes available to active non-owner members", () => {
    expect(
      resolvePostAuthDestination({
        featureEnabled: true,
        membershipRole: "EDITOR",
        userId: "member-1",
        onboarding,
        requestedPath: "/app/create?from=invite",
      }),
    ).toBe("/app/create?from=invite");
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
