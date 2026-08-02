import { describe, expect, it } from "vitest";
import { resolveBusinessStrategyPack } from "@/lib/content-intelligence/strategy-packs";

describe("business strategy packs", () => {
  it("gives SaaS product evidence priority over generic visual treatment", () => {
    const pack = resolveBusinessStrategyPack("saas");
    expect(pack.id).toBe("saas-product-evidence-v1");
    expect(pack.formatPriorities.slice(0, 2)).toEqual([
      "product_screenshot",
      "screenshot_walkthrough",
    ]);
  });

  it("returns evidence-first guidance for a business model without a dedicated pack", () => {
    const pack = resolveBusinessStrategyPack("agency");
    expect(pack.id).toBe("generic-evidence-first-v1");
    expect(pack.guidance).toMatch(/approved brand evidence/i);
  });
});
