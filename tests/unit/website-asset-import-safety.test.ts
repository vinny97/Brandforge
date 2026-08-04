import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

describe("website asset import safety", () => {
  it("does not auto-approve website imports into the brand library", () => {
    const source = readFileSync(
      resolve(process.cwd(), "lib/business-research/website-assets.ts"),
      "utf8",
    );
    expect(source).toContain('approval_status: "PENDING"');
    expect(source).toContain('eligibility_status: "NEEDS_REVIEW"');
    expect(source).not.toMatch(
      /from\("assets"\)[\s\S]{0,400}approval_status:\s*"APPROVED"/,
    );
  });

  it("exposes customer review for proposed website findings", () => {
    const page = readFileSync(
      resolve(process.cwd(), "app/app/brand/business-intelligence/page.tsx"),
      "utf8",
    );
    const actions = readFileSync(
      resolve(process.cwd(), "app/actions/website-findings.ts"),
      "utf8",
    );
    expect(page).toContain("WebsiteFindingsReview");
    expect(actions).toContain("confirmation_status: \"CONFIRMED\"");
    expect(actions).toContain("confirmation_status: \"REJECTED\"");
  });
});
