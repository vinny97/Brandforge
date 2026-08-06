import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

describe("loading button feedback", () => {
  it("ships a shared LoadingButton with busy accessibility", () => {
    const source = readFileSync(
      resolve(process.cwd(), "components/ui/loading-button.tsx"),
      "utf8",
    );
    expect(source).toContain("aria-busy");
    expect(source).toContain("useFormStatus");
    expect(source).toContain("loadingLabel");
    expect(source).toContain("animate-spin");
    expect(source).toContain("motion-reduce:animate-none");
  });

  it("onboarding submit button delegates to LoadingButton", () => {
    const source = readFileSync(
      resolve(process.cwd(), "components/onboarding/onboarding-submit-button.tsx"),
      "utf8",
    );
    expect(source).toContain("OnboardingLoadingButton");
    expect(source).toContain("pendingLabel");
  });

  it("upgrade and checkout use descriptive loading labels", () => {
    const upgrade = readFileSync(
      resolve(process.cwd(), "components/onboarding/upgrade-moment.tsx"),
      "utf8",
    );
    expect(upgrade).toContain("Opening secure checkout…");
    expect(upgrade).toContain("OnboardingSubmitButton");

    const checkout = readFileSync(
      resolve(process.cwd(), "components/billing/checkout-loading-button.tsx"),
      "utf8",
    );
    expect(checkout).toContain("Opening secure checkout…");
  });
});
