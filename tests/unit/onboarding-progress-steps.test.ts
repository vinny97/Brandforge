import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  resolve(process.cwd(), "app/app/onboarding/page.tsx"),
  "utf8",
);

describe("onboarding progress steps", () => {
  it("keeps Firecrawl scanning in the Brand stage rather than Automation", () => {
    expect(source).toContain('if (step === "analyse" || step === "scan") return 1;');
  });
});
