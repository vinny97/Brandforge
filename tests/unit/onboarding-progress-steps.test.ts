import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  resolve(process.cwd(), "app/app/onboarding/page.tsx"),
  "utf8",
);

describe("onboarding progress steps", () => {
  it("keeps Firecrawl scanning mapped to the business stage in the shell", () => {
    const shell = readFileSync(
      resolve(process.cwd(), "lib/onboarding/shell-config.ts"),
      "utf8",
    );
    expect(shell).toContain("scan:");
    expect(shell).toContain("progressIndex: 0");
  });

  it("does not expose raw crawl sources or asset candidates in the customer review", () => {
    const reviewSource = readFileSync(
      resolve(process.cwd(), "components/onboarding/core-business-review.tsx"),
      "utf8",
    );
    expect(reviewSource).not.toContain("Sources and visual candidates");
    expect(reviewSource).not.toContain("confirmedAssetIds");
    expect(reviewSource).toContain("suggestedDescription");
    expect(reviewSource).toContain("TagMultiSelect");
    expect(reviewSource).not.toContain('label="Who you serve"');
  });

  it("waits for profile synthesis before unlocking Review", () => {
    const progressSource = readFileSync(
      resolve(process.cwd(), "components/onboarding/fast-scan-progress.tsx"),
      "utf8",
    );
    expect(progressSource).toContain(
      "scan?.profile_ready && scan?.content_ready",
    );
    expect(progressSource).toContain("needs_manual_input");
    expect(progressSource).toContain('step: "review"');
    // Never jump straight from scan to preview/creating.
    expect(progressSource).not.toContain('preview_ready ? "preview"');
  });

  it("shows active scan discoveries and continues to review only", () => {
    const progressSource = readFileSync(
      resolve(process.cwd(), "components/onboarding/fast-scan-progress.tsx"),
      "utf8",
    );
    expect(progressSource).toContain("router.replace(reviewUrl)");
    expect(progressSource).toContain('params.set("returnTo", returnTo)');
    expect(progressSource).toContain("EXPECTED_SCAN_SECONDS");
    expect(progressSource).toContain("DiscoveryList");
    expect(progressSource).toContain("Usually takes around 1–2 minutes");
    expect(source).toContain("returnTo={params.returnTo}");
  });

  it("uses a centred shell with progress line only (no step name labels)", () => {
    const shell = readFileSync(
      resolve(process.cwd(), "components/onboarding/onboarding-shell.tsx"),
      "utf8",
    );
    const progress = readFileSync(
      resolve(process.cwd(), "components/onboarding/onboarding-progress.tsx"),
      "utf8",
    );
    expect(shell).toContain("justify-center");
    expect(shell).toContain("flex-1");
    expect(shell).not.toContain("Step 1 of 6");
    // Progress bar is a line only — no Business/Review/Photos labels.
    expect(progress).not.toContain("step.label");
    expect(progress).toContain('role="progressbar"');
  });
});
