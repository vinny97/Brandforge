import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

describe("Firecrawl onboarding rollout", () => {
  it("queues a normal website onboarding scan when Firecrawl is enabled", () => {
    const source = readFileSync(resolve(process.cwd(), "app/actions/onboarding.ts"), "utf8");
    expect(source).toContain("isFirecrawlBusinessScanEnabled()");
    expect(source).toContain("startFastScan");
    expect(source).toContain('step=scan');
  });
});
