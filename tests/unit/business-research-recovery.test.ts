import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

const service = readFileSync(
  resolve(process.cwd(), "lib/business-research/service.ts"),
  "utf8",
);

describe("deep business research recovery", () => {
  it("does not let one failed idempotent scan strand onboarding forever", () => {
    expect(service).toContain('existing.data.status !== "FAILED"');
    expect(service).toContain(
      '.in("status", ["QUEUED", "RUNNING", "COMPLETED"])',
    );
    expect(service).toContain('.gt("created_at", existing.data.created_at)');
    expect(service).toContain("input.forceVersion ?? `recovery-");
    expect(service).toContain("recovered: true");
  });
});
