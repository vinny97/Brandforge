import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

function source(path: string) {
  return readFileSync(resolve(process.cwd(), path), "utf8");
}

describe("background onboarding preview", () => {
  it("moves from preferences to checkout while renders continue", () => {
    const preferences = source("app/actions/onboarding-preferences.ts");
    expect(preferences).toContain("AWAITING_UPGRADE");
    expect(preferences).toContain("/app/subscribe?returnTo=");
    expect(preferences).not.toContain('step: "creating"');
  });

  it("redirects legacy creation links to checkout instead of a waiting screen", () => {
    const onboarding = source("app/app/onboarding/page.tsx");
    expect(onboarding).toContain('step === "creating"');
    expect(onboarding).toContain("old blocking-preview flow");
    expect(onboarding).toContain("/app/subscribe?returnTo=");
  });

  it("shows completed previews on checkout and refreshes without blocking", () => {
    const subscribe = source("app/app/subscribe/page.tsx");
    const refresh = source(
      "components/onboarding/subscribe-preview-refresh.tsx",
    );
    expect(subscribe).toContain("<ContentPreview");
    expect(subscribe).toContain("showUpgrade={false}");
    expect(refresh).toContain("router.refresh()");
  });

  it("returns paid customers directly to the app", () => {
    const upgrade = source("app/actions/onboarding-preview.ts");
    const success = source("app/api/stripe/checkout/success/route.ts");
    expect(upgrade).toContain('const returnTo = "/app"');
    expect(success).not.toContain("step=channels");
  });
});
