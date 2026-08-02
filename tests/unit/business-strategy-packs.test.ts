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

  it("covers every supported business model with a dedicated pack", () => {
    const pack = resolveBusinessStrategyPack("agency");
    expect(pack.id).toBe("agency-expertise-proof-v1");
    expect(pack.guidance).toMatch(/approved evidence/i);
    expect(resolveBusinessStrategyPack("health_wellness").id).toBe(
      "health-wellness-trust-v1",
    );
    expect(resolveBusinessStrategyPack("marketplace").id).toBe(
      "marketplace-connection-v1",
    );
  });
});
