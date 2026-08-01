import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

describe("website asset approval UI", () => {
  it("offers every required review action and source context", () => {
    const source = fs.readFileSync(
      path.join(
        process.cwd(),
        "components/brand/discovered-website-assets.tsx",
      ),
      "utf8",
    );
    for (const text of [
      "Approve",
      "Reject",
      "Preferred",
      "Do not use",
      "Decorative only",
      "Classification",
      "Open source page",
      "Low resolution",
    ])
      expect(source).toContain(text);
  });
});
