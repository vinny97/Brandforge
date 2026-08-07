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
    expect(reviewSource).toContain("audiences");
  });

  it("waits for profile synthesis before unlocking Review", () => {
    const progressSource = readFileSync(
      resolve(process.cwd(), "components/onboarding/fast-scan-progress.tsx"),
      "utf8",
    );
    expect(progressSource).toContain("scanComplete && scan?.profile_ready");
    expect(progressSource).toContain('step: "review"');
    // Never jump straight from scan to preview/creating.
    expect(progressSource).not.toContain('preview_ready ? "preview"');
  });

  it("shows active scan feedback and continues to review only", () => {
    const progressSource = readFileSync(
      resolve(process.cwd(), "components/onboarding/fast-scan-progress.tsx"),
      "utf8",
    );
    expect(progressSource).toContain("Review your profile →");
    expect(progressSource).toContain('params.set("returnTo", returnTo)');
    expect(progressSource).toContain("EXPECTED_SCAN_SECONDS");
    expect(source).toContain("returnTo={params.returnTo}");
  });
});
