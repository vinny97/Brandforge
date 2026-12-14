import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

function source(path: string) {
  return readFileSync(resolve(process.cwd(), path), "utf8");
}

describe("background onboarding preview", () => {
  it("starts the free preview only after the commercial brief is saved", () => {
    const onboarding = source("app/actions/onboarding.ts");
    const photos = source("app/actions/onboarding-photos.ts");
    const preferences = source("app/actions/onboarding-preferences.ts");
    const coreConfirmation = onboarding.slice(
      onboarding.indexOf("export async function confirmCoreBusinessProfile"),
      onboarding.indexOf("export async function uploadBrandLogo"),
    );
    expect(coreConfirmation).toContain('step: "intelligence"');
    expect(coreConfirmation).not.toContain(
      "new OnboardingPreviewService(admin).prepare",
    );
    expect(photos).not.toContain("new OnboardingPreviewService(admin).prepare");
    expect(photos).toContain("goal, priority offer and audience");
    expect(preferences).toContain(
      "new OnboardingPreviewService(admin).prepare",
    );
    expect(preferences).toContain("primary_offer_preference");
    expect(preferences).toContain("audience_focus_preference");
  });

  it("queues deep research after preferences, not while confirming the business", () => {
    const onboarding = source("app/actions/onboarding.ts");
    const preferences = source("app/actions/onboarding-preferences.ts");
    const preview = source("lib/onboarding/preview-service.ts");
    const coreConfirmation = onboarding.slice(
      onboarding.indexOf("export async function confirmCoreBusinessProfile"),
      onboarding.indexOf("export async function uploadBrandLogo"),
    );
    const conversionConfirmation = coreConfirmation.slice(
      coreConfirmation.indexOf(
        "if (isConversionOnboardingEnabledForWorkspace(brand.workspace_id))",
      ),
      coreConfirmation.indexOf(
        '\n  const { error: onboardingError } = await admin',
        coreConfirmation.indexOf(
          "if (isConversionOnboardingEnabledForWorkspace(brand.workspace_id))",
        ),
      ),
    );
    expect(conversionConfirmation).not.toContain("startDeepScan(");
    expect(conversionConfirmation).toContain('step: "intelligence"');
    expect(preferences).toContain("startDeepScan(");
    expect(preferences).toContain(
      "confirmedResearchRunId || latestCompletedRun?.id || brandId",
    );
    expect(preview).toContain(
      'latestDeepRun.status === "QUEUED" || latestDeepRun.status === "RUNNING"',
    );
    expect(preview).toContain('"DEEP_RESEARCH_PENDING"');
  });

  it("recovers a failed deep scan without creating an unlimited retry loop", () => {
    const statusRoute = source("app/api/onboarding/preview-status/route.ts");
    const recoveryAction = source("app/actions/onboarding-preview.ts");
    expect(statusRoute).toContain("(failedDeepScanCount ?? 0) < 2");
    expect(statusRoute).toContain("onboarding-auto-recovery-");
    expect(recoveryAction).toContain("onboarding-user-recovery-");
    expect(recoveryAction).toContain("new BusinessResearchService(admin)");
  });

  it("holds before checkout until both creatives are ready", () => {
    const preferences = source("app/actions/onboarding-preferences.ts");
    expect(preferences).toContain("GENERATING_PREVIEW_POSTS");
    expect(preferences).toContain('step: "creating"');
    expect(preferences).not.toContain("redirect(`/app/subscribe?returnTo=");
  });

  it("opens checkout only after the quality gate reports both posts ready", () => {
    const onboarding = source("app/app/onboarding/page.tsx");
    const progress = source(
      "components/onboarding/progressive-discoveries.tsx",
    );
    const subscribe = source("app/app/subscribe/page.tsx");
    expect(onboarding).toContain('step === "creating"');
    expect(onboarding).toContain("<ProgressiveDiscoveries");
    expect(progress).toContain("if (data.ready)");
    expect(progress).not.toContain("data.ready || data.freeCount > 0");
    expect(subscribe).toContain("canShowUpgradeMoment");
    expect(subscribe).toContain("previewBrand && !previewReady");
  });

  it("keeps the preview route usable when optional preview hydration fails", () => {
    const onboarding = source("app/app/onboarding/page.tsx");
    expect(onboarding).toContain("Onboarding preview hydration failed");
    expect(onboarding).toContain("contentPreview = null");
    expect(onboarding).toContain("plannedIdeaCount = 0");
  });

  it("shows only completed previews beside checkout", () => {
    const subscribe = source("app/app/subscribe/page.tsx");
    expect(subscribe).toContain("<ContentPreview");
    expect(subscribe).toContain("showUpgrade={false}");
    expect(subscribe).toContain("Your first week, ready to schedule");
    expect(subscribe).toContain("Unlock your plan");
    expect(subscribe).not.toContain("<SubscribePreviewRefresh");
  });

  it("asks onboarding preferences one question at a time", () => {
    const preferences = source(
      "components/onboarding/personalisation-preferences.tsx",
    );
    expect(preferences).toContain("Question ${number} of 5");
    expect(preferences).toContain('"processing-goal"');
    expect(preferences).toContain('"processing-offer"');
    expect(preferences).toContain('"processing-audience"');
    expect(preferences).toContain(
      "Reviewing ${uploadedPhotoCount} uploaded photo",
    );
    expect(preferences).toContain("Continue now");
    expect(preferences).not.toContain("Preview building in the background");
  });

  it("does not label a slow-but-pending render as a failed post", () => {
    const discoveries = source(
      "components/onboarding/progressive-discoveries.tsx",
    );
    expect(discoveries).toContain(
      "const takingLongerThanExpected = hardTimeout && !showRecovery && !ready",
    );
    expect(discoveries).not.toContain(
      "const showRecovery = hardTimeout || allFailed || someFailed || hungWithNone",
    );
  });

  it("returns paid customers directly to the app", () => {
    const upgrade = source("app/actions/onboarding-preview.ts");
    const success = source("app/api/stripe/checkout/success/route.ts");
    const freeTest = source("app/actions/free-test-account.ts");
    expect(upgrade).toContain('const returnTo = "/app"');
    expect(success).not.toContain("step=channels");
    expect(success).toContain('status: "CORE_COMPLETE"');
    expect(success).toContain("core_completed_at");
    expect(freeTest).toContain('status: "CORE_COMPLETE"');
  });

  it("supports multi-photo onboarding uploads and non-blocking post-payment jobs", () => {
    const nextConfig = source("next.config.ts");
    const onboardingActions = source("app/actions/onboarding.ts");
    expect(nextConfig).toContain("bodySizeLimit:");
    expect(onboardingActions).toContain("after(async () =>");
  });
});
