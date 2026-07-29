import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

describe("prepared dashboard handoff", () => {
  it("keeps the post-confirmation landing route explicit and non-empty", () => {
    const source = readFileSync(resolve(process.cwd(), "app/actions/onboarding.ts"), "utf8");
    expect(source).toContain("/app?welcome=ready&prepared=1");
  });
});
