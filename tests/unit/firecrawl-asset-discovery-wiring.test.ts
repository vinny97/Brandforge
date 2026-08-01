import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

describe("Firecrawl asset discovery wiring", () => {
  it("gates website image persistence and keeps discoveries proposed", () => {
    const source = fs.readFileSync(
      path.join(process.cwd(), "lib/business-research/service.ts"),
      "utf8",
    );
    expect(source).toContain("isFirecrawlAssetDiscoveryEnabled()");
    expect(source).toContain('result.provider === "FIRECRAWL"');
    expect(source).toContain('approval_status: "PENDING"');
    expect(source).toContain('approval_state: "proposed"');
  });

  it("declares the discovery flag disabled by default", () => {
    const environment = fs.readFileSync(
      path.join(process.cwd(), ".env.example"),
      "utf8",
    );
    expect(environment).toContain("FIRECRAWL_ASSET_DISCOVERY_ENABLED=false");
  });
});
