import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const actionSource = readFileSync(
  resolve(process.cwd(), "app/actions/onboarding.ts"),
  "utf8",
);
const reviewSource = readFileSync(
  resolve(process.cwd(), "components/onboarding/core-business-review.tsx"),
  "utf8",
);
const errorSource = readFileSync(
  resolve(process.cwd(), "app/app/onboarding/error.tsx"),
  "utf8",
);

describe("onboarding customer-facing errors", () => {
  it("redirects core-profile validation failures back to Review", () => {
    expect(actionSource).toContain("redirectToBusinessReviewError");
    expect(actionSource).not.toContain(
      'throw new Error(\n      "Confirm a business name, category, and meaningful description before continuing.",',
    );
  });

  it("renders validation and unexpected errors in the onboarding UI", () => {
    expect(reviewSource).toContain('role="alert"');
    expect(reviewSource).toContain("errorMessage");
    expect(errorSource).toContain("We couldn’t load this step.");
    expect(errorSource).toContain("Try again");
    expect(errorSource).toContain("Continue manually");
    expect(errorSource).toContain("Go to dashboard");
  });
});
