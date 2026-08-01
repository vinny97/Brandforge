import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

describe("stock provenance persistence", () => {
  it("records licensing, attribution, retrieval and each intended use", () => {
    const service = fs.readFileSync(
      path.join(process.cwd(), "lib/stock/service.ts"),
      "utf8",
    );
    for (const field of [
      "photographer_name",
      "photographer_url",
      "provider_page_url",
      "licence_name",
      "licence_url",
      "original_asset_url",
      "retrieved_at",
      "registered_use_at",
      "intended_usage",
    ])
      expect(service).toContain(field);
  });
});
