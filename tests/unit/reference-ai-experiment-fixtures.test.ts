import { describe, expect, it } from "vitest";

import { referenceExperimentFixtures } from "../../scripts/reference-ai-experiment-fixtures";

describe("reference AI experiment fixtures", () => {
  it("keeps a small, varied, experiment-only reference set", () => {
    expect(referenceExperimentFixtures).toHaveLength(10);
    expect(new Set(referenceExperimentFixtures.map((item) => item.id)).size).toBe(10);
    expect(referenceExperimentFixtures.every((item) => item.creativeContext === "ORGANIC_SOCIAL")).toBe(true);
    expect(referenceExperimentFixtures.some((item) => item.businessTypes.includes("ecommerce"))).toBe(true);
    expect(referenceExperimentFixtures.some((item) => item.businessTypes.includes("beauty_wellness"))).toBe(true);
    expect(referenceExperimentFixtures.some((item) => item.businessTypes.includes("saas"))).toBe(true);
    expect(referenceExperimentFixtures.some((item) => item.businessTypes.includes("local_service"))).toBe(true);
  });
});
