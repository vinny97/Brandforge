import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

function source(path: string) {
  return readFileSync(resolve(process.cwd(), path), "utf8");
}

describe("background onboarding preview", () => {
  it("starts the free preview after the optional photo decision", () => {
    const onboarding = source("app/actions/onboarding.ts");
    const photos = source("app/actions/onboarding-photos.ts");
    const coreConfirmation = onboarding.slice(
      onboarding.indexOf("export async function confirmCoreBusinessProfile"),
      onboarding.indexOf("export async function uploadBrandLogo"),
    );
    expect(coreConfirmation).toContain('step: "photos"');
    expect(coreConfirmation).not.toContain(
      "new OnboardingPreviewService(admin).prepare",
    );
    expect(photos).toContain("Preview prepare after onboarding photos");
    expect(photos).toContain("new OnboardingPreviewService(admin).prepare");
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
    expect(preferences).toContain('"processing-frequency"');
    expect(preferences).toContain("Reviewing ${uploadedPhotoCount} uploaded photo");
    expect(preferences).toContain("Continue now");
    expect(preferences).not.toContain("Preview building in the background");
  });

  it("returns paid customers directly to the app", () => {
    const upgrade = source("app/actions/onboarding-preview.ts");
    const success = source("app/api/stripe/checkout/success/route.ts");
    expect(upgrade).toContain('const returnTo = "/app"');
    expect(success).not.toContain("step=channels");
  });
});
