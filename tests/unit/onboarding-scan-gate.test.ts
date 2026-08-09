import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const scanProgress = readFileSync(
  resolve(process.cwd(), "components/onboarding/fast-scan-progress.tsx"),
  "utf8",
);
const onboardingPage = readFileSync(
  resolve(process.cwd(), "app/app/onboarding/page.tsx"),
  "utf8",
);

describe("onboarding scan gate", () => {
  it("does not offer review while profile synthesis is still running", () => {
    expect(scanProgress).toContain("const canContinue = complete || failed;");
    expect(scanProgress).not.toContain("SYNTHESIS_ESCAPE_SECONDS");
  });

  it("redirects direct review links back to the active scan", () => {
    expect(onboardingPage).toContain("BUSINESS_PROFILE_SYNTHESIS");
    expect(onboardingPage).toContain('step: "scan"');
    expect(onboardingPage).toContain('synthesisJob?.status !== "COMPLETED"');
    expect(onboardingPage).toContain('synthesisJob?.status !== "SUCCEEDED"');
  });
});
