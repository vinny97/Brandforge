import { describe, expect, it } from "vitest";
import { getBusinessResearchProvider } from "@/lib/business-research/provider-registry";

describe("business research provider foundation", () => {
  it("keeps production selection on the provider-neutral legacy adapter while Firecrawl is disabled", () => {
    expect(getBusinessResearchProvider().name).toBe("LEGACY_ANALYZER");
  });

  it("keeps Firecrawl disabled unless its explicit rollout flag is enabled", () => {
    expect(() => getBusinessResearchProvider("FIRECRAWL")).toThrow(
      "Firecrawl research is disabled.",
    );
  });
});
