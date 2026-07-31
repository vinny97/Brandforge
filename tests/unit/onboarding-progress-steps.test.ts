import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  resolve(process.cwd(), "app/app/onboarding/page.tsx"),
  "utf8",
);

describe("onboarding progress steps", () => {
  it("keeps Firecrawl scanning in the Brand stage rather than Automation", () => {
    expect(source).toContain(
      'if (step === "analyse" || step === "scan") return 1;',
    );
  });

  it("does not expose raw crawl sources or asset candidates in the customer review", () => {
    const reviewSource = readFileSync(
      resolve(process.cwd(), "components/onboarding/core-business-review.tsx"),
      "utf8",
    );
    expect(reviewSource).not.toContain("Sources and visual candidates");
    expect(reviewSource).not.toContain("confirmedAssetIds");
    expect(reviewSource).toContain("suggestedDescription");
  });

  it("waits for profile synthesis before unlocking Review", () => {
    const progressSource = readFileSync(
      resolve(process.cwd(), "components/onboarding/fast-scan-progress.tsx"),
      "utf8",
    );
    expect(progressSource).toContain("scanComplete && scan?.profile_ready");
    expect(progressSource).toContain("We’re finishing your business profile.");
  });

  it("shows active scan feedback and keeps the subscription destination", () => {
    const progressSource = readFileSync(
      resolve(process.cwd(), "components/onboarding/fast-scan-progress.tsx"),
      "utf8",
    );
    expect(progressSource).toContain('className="animate-spin"');
    expect(progressSource).toContain("seconds remaining");
    expect(progressSource).toContain("Please keep this tab open");
    expect(progressSource).toContain('params.set("returnTo", returnTo)');
    expect(source).toContain("returnTo={params.returnTo}");
  });
});
