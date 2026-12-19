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
    // Review navigation is gated on full completion only: scan done AND the
    // synthesized profile/content are both ready.
    expect(scanProgress).toContain(
      "scanComplete && scan?.profile_ready && scan?.content_ready",
    );
    expect(scanProgress).toContain("if (!complete) return;");
    // A stalled synthesis shows a support escape hatch, never an auto-advance.
    expect(scanProgress).not.toContain("SYNTHESIS_ESCAPE_SECONDS");
  });

  it("redirects direct review links back to the active scan", () => {
    expect(onboardingPage).toContain("BUSINESS_PROFILE_SYNTHESIS");
    expect(onboardingPage).toContain('step: "scan"');
    expect(onboardingPage).toContain('synthesisJob?.status !== "COMPLETED"');
    expect(onboardingPage).toContain('synthesisJob?.status !== "SUCCEEDED"');
  });
});
