import { describe, expect, it } from "vitest";
import {
  onboardingAllowsDashboard,
  onboardingRouteFor,
  onboardingStepRequiresSubscription,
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
  it("blocks dashboard until CORE_COMPLETE — not at preview", () => {
    expect(onboardingAllowsDashboard("REVIEW_REQUIRED")).toBe(false);
    expect(onboardingAllowsDashboard("PREVIEW_READY")).toBe(false);
    expect(onboardingAllowsDashboard("AWAITING_UPGRADE")).toBe(false);
    expect(onboardingAllowsDashboard("SUBSCRIPTION_ACTIVE")).toBe(false);
    expect(onboardingAllowsDashboard("CHANNEL_SETUP")).toBe(false);
    expect(onboardingAllowsDashboard("MODE_SETUP")).toBe(false);
    expect(onboardingAllowsDashboard("CORE_COMPLETE")).toBe(true);
    expect(onboardingAllowsDashboard("DEEP_SCAN_QUEUED")).toBe(true);
    expect(onboardingWizardFinished("PREVIEW_READY")).toBe(false);
    expect(onboardingWizardFinished("AWAITING_UPGRADE")).toBe(false);
    expect(onboardingWizardFinished("CORE_COMPLETE")).toBe(true);
  });

  it("does not treat mid-wizard deep scan as finished when core is not complete", () => {
    expect(onboardingAllowsDashboard("DEEP_SCAN_QUEUED", null)).toBe(false);
    expect(onboardingAllowsDashboard("DEEP_SCAN_RUNNING", null)).toBe(false);
    expect(onboardingAllowsDashboard("COMPLETE", null)).toBe(false);
    expect(onboardingWizardFinished("DEEP_SCAN_QUEUED", null)).toBe(false);
    expect(onboardingWizardFinished("DEEP_SCAN_RUNNING", null)).toBe(false);
    expect(onboardingWizardFinished("COMPLETE", null)).toBe(false);
    // Post-core enrichment still unlocks dashboard.
    expect(
      onboardingAllowsDashboard("DEEP_SCAN_QUEUED", "2026-08-07T12:00:00Z"),
    ).toBe(true);
    expect(
      onboardingWizardFinished("DEEP_SCAN_QUEUED", "2026-08-07T12:00:00Z"),
    ).toBe(true);
  });

  it("keeps conversion users on photos after confirm when deep scan is queued", () => {
    expect(
      resolvePostAuthDestination({
        featureEnabled: true,
        membershipRole: "OWNER",
        userId: "owner-1",
        onboarding: {
          ...onboarding,
          status: "DEEP_SCAN_QUEUED",
          core_completed_at: null,
        },
        requestedPath: "/app/onboarding?brandId=brand-1&step=photos",
        hasActiveSubscription: false,
      }),
    ).toBe("/app/onboarding?brandId=brand-1&step=photos");
    expect(
      resolvePostAuthDestination({
        featureEnabled: true,
        membershipRole: "OWNER",
        userId: "owner-1",
        onboarding: {
          ...onboarding,
          status: "DEEP_SCAN_QUEUED",
          core_completed_at: null,
        },
        requestedPath: "/app",
        hasActiveSubscription: false,
      }),
    ).toBe("/app/onboarding?brandId=brand-1&step=photos");
  });

  it("requires subscription for channels and mode only", () => {
    expect(onboardingStepRequiresSubscription("preview")).toBe(false);
    expect(onboardingStepRequiresSubscription("creating")).toBe(false);
    expect(onboardingStepRequiresSubscription("channels")).toBe(true);
    expect(onboardingStepRequiresSubscription("mode")).toBe(true);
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
        hasActiveSubscription: true,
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
        hasActiveSubscription: true,
      }),
    ).toBe(
      "/app/subscribe?returnTo=%2Fapp%3Fwelcome%3Dready%26prepared%3D1",
    );
  });

  it("leaves a stale onboarding URL for its return destination once complete", () => {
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
          "/app/onboarding?brandId=brand-1&returnTo=%2Fapp%2Fcalendar",
        hasActiveSubscription: true,
      }),
    ).toBe("/app/calendar");
  });

  it("forces preview and blocks dashboard when previews are ready but unpaid", () => {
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
        hasActiveSubscription: false,
      }),
    ).toBe("/app/onboarding?brandId=brand-1&step=preview");
    // Channels without subscription → preview
    expect(
      resolvePostAuthDestination({
        featureEnabled: true,
        membershipRole: "OWNER",
        userId: "owner-1",
        onboarding: previewReady,
        requestedPath: "/app/onboarding?brandId=brand-1&step=channels",
        hasActiveSubscription: false,
      }),
    ).toBe("/app/onboarding?brandId=brand-1&step=preview");
    // Mode without subscription → preview
    expect(
      resolvePostAuthDestination({
        featureEnabled: true,
        membershipRole: "OWNER",
        userId: "owner-1",
        onboarding: previewReady,
        requestedPath: "/app/onboarding?brandId=brand-1&step=mode",
        hasActiveSubscription: false,
      }),
    ).toBe("/app/onboarding?brandId=brand-1&step=preview");
    // Dashboard blocked
    expect(
      resolvePostAuthDestination({
        featureEnabled: true,
        membershipRole: "OWNER",
        userId: "owner-1",
        onboarding: previewReady,
        requestedPath: "/app",
        hasActiveSubscription: false,
      }),
    ).toBe("/app/onboarding?brandId=brand-1&step=preview");
    expect(
      resolvePostAuthDestination({
        featureEnabled: true,
        membershipRole: "OWNER",
        userId: "owner-1",
        onboarding: previewReady,
        requestedPath: "/app/onboarding?brandId=brand-1",
        hasActiveSubscription: false,
      }),
    ).toBe("/app/onboarding?brandId=brand-1&step=preview");
  });

  it("allows channels after subscription while wizard unfinished", () => {
    expect(
      resolvePostAuthDestination({
        featureEnabled: true,
        membershipRole: "OWNER",
        userId: "owner-1",
        onboarding: {
          ...onboarding,
          status: "SUBSCRIPTION_ACTIVE",
        },
        requestedPath: "/app/onboarding?brandId=brand-1&step=channels",
        hasActiveSubscription: true,
      }),
    ).toBe("/app/onboarding?brandId=brand-1&step=channels");
  });

  it("redirects legacy competitors step to review", () => {
    expect(
      onboardingRouteFor({
        featureEnabled: true,
        membershipRole: "OWNER",
        userId: "owner-1",
        onboarding: { ...onboarding, status: "PREVIEW_READY" },
        requestedPath: "/app/onboarding?brandId=brand-1&step=competitors",
        hasActiveSubscription: false,
      }),
    ).toBe("/app/onboarding?brandId=brand-1&step=review");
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

  it("allows the intelligence step after confirming business review", () => {
    expect(
      resolvePostAuthDestination({
        featureEnabled: true,
        membershipRole: "OWNER",
        userId: "owner-1",
        onboarding: { ...onboarding, status: "REVIEW_REQUIRED" },
        requestedPath: "/app/onboarding?brandId=brand-1&step=intelligence&runId=run-1",
        hasActiveSubscription: false,
      }),
    ).toBe("/app/onboarding?brandId=brand-1&step=intelligence&runId=run-1");
  });

  it("allows /app/subscribe once previews are ready or awaiting upgrade, but blocks it earlier", () => {
    expect(
      resolvePostAuthDestination({
        featureEnabled: true,
        membershipRole: "OWNER",
        userId: "owner-1",
        onboarding: { ...onboarding, status: "AWAITING_UPGRADE" },
        requestedPath: "/app/subscribe?returnTo=%2Fapp",
        hasActiveSubscription: false,
      }),
    ).toBe("/app/subscribe?returnTo=%2Fapp");
    expect(
      resolvePostAuthDestination({
        featureEnabled: true,
        membershipRole: "OWNER",
        userId: "owner-1",
        onboarding: { ...onboarding, status: "PREVIEW_READY" },
        requestedPath: "/app/subscribe?returnTo=%2Fapp",
        hasActiveSubscription: false,
      }),
    ).toBe("/app/subscribe?returnTo=%2Fapp");
    expect(
      resolvePostAuthDestination({
        featureEnabled: true,
        membershipRole: "OWNER",
        userId: "owner-1",
        onboarding: { ...onboarding, status: "REVIEW_REQUIRED" },
        requestedPath: "/app/subscribe?returnTo=%2Fapp",
        hasActiveSubscription: false,
      }),
    ).toBe(
      "/app/onboarding?brandId=brand-1&step=review&returnTo=%2Fapp%2Fsubscribe%3FreturnTo%3D%252Fapp",
    );
  });

  it("preserves query parameters on /app while rejecting non-app paths", () => {
    expect(
      safeOnboardingReturnPath("/app?setup=autopilot&welcome=ready"),
    ).toBe("/app?setup=autopilot&welcome=ready");
    expect(
      safeOnboardingReturnPath("/app?checkout=subscription_success"),
    ).toBe("/app?checkout=subscription_success");
    expect(safeOnboardingReturnPath("/application")).toBe("/app");
    expect(safeOnboardingReturnPath("/app/../login")).toBe("/app");
    expect(
      resolvePostAuthDestination({
        featureEnabled: true,
        membershipRole: "OWNER",
        userId: "owner-1",
        onboarding: {
          ...onboarding,
          status: "CORE_COMPLETE",
          core_completed_at: "2026-08-07T12:00:00Z",
        },
        requestedPath: "/app?checkout=subscription_success",
        hasActiveSubscription: true,
      }),
    ).toBe("/app?checkout=subscription_success");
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
