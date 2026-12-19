import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  loadAdaptiveIdeasContext: vi.fn(),
}));

vi.mock("@/lib/ideas/ideas-service", () => ({
  loadAdaptiveIdeasContext: mocks.loadAdaptiveIdeasContext,
}));

import {
  buildTimelyContextInstruction,
  loadTimelyContextInstruction,
} from "@/lib/content/timely-context";
import type { AdaptiveIdeasContext } from "@/lib/ideas/adaptive-context";

function contextFixture(
  overrides: Partial<AdaptiveIdeasContext> = {},
): AdaptiveIdeasContext {
  return {
    venueArchetype: "sports_bar",
    countryCode: "GB",
    verifiedMenuItems: [],
    weatherTriggers: [],
    seasonalTriggers: [],
    sportsTriggers: [],
    opportunityTriggers: [],
    learningGuidance: [],
    preferredFormats: [],
    preferredRecipes: [],
    avoidRecipes: [],
    groundingRules: [],
    learningStats: { acceptedCount: 0, dismissedCount: 0 },
    ...overrides,
  };
}

describe("buildTimelyContextInstruction", () => {
  it("returns null when there is nothing to say", () => {
    expect(buildTimelyContextInstruction(contextFixture())).toBeNull();
  });

  it("includes seasonal triggers and the grounding guardrail", () => {
    const instruction = buildTimelyContextInstruction(
      contextFixture({
        seasonalTriggers: [
          "December festive season: feature verified Christmas/winter drinks (mulled wine).",
        ],
      }),
    );
    expect(instruction).toContain("Timely angles");
    expect(instruction).toContain("mulled wine");
    expect(instruction).toContain(
      "Never present a timely angle as a confirmed",
    );
  });

  it("caps trigger counts (2 seasonal, 2 sports, 1 weather)", () => {
    const instruction = buildTimelyContextInstruction(
      contextFixture({
        seasonalTriggers: ["s1", "s2", "s3", "s4"],
        sportsTriggers: ["p1", "p2", "p3", "p4"],
        weatherTriggers: ["w1", "w2", "w3"],
      }),
    )!;
    expect(instruction).toContain("s1");
    expect(instruction).toContain("s2");
    expect(instruction).not.toContain("s3");
    expect(instruction).toContain("p1");
    expect(instruction).toContain("p2");
    expect(instruction).not.toContain("p3");
    expect(instruction).toContain("w1");
    expect(instruction).not.toContain("w2");
  });

  it("includes grounding rules and owner learning when present", () => {
    const instruction = buildTimelyContextInstruction(
      contextFixture({
        groundingRules: ["Only refer to these verified items: flat white."],
        learningGuidance: ["User accepted matchday angles."],
      }),
    )!;
    expect(instruction).toContain("Business grounding rules");
    expect(instruction).toContain("flat white");
    expect(instruction).toContain("Owner preference learning");
    expect(instruction).toContain("matchday angles");
  });
});

describe("loadTimelyContextInstruction", () => {
  const database = {} as never;
  const originalFlag = process.env.FEATURE_CONTENT_SEASONAL_V1;

  afterEach(() => {
    if (originalFlag === undefined) {
      delete process.env.FEATURE_CONTENT_SEASONAL_V1;
    } else {
      process.env.FEATURE_CONTENT_SEASONAL_V1 = originalFlag;
    }
    mocks.loadAdaptiveIdeasContext.mockReset();
  });

  it("returns null without loading when the feature flag is off", async () => {
    process.env.FEATURE_CONTENT_SEASONAL_V1 = "false";
    const result = await loadTimelyContextInstruction({
      database,
      workspaceId: "ws",
      brandId: "br",
    });
    expect(result).toBeNull();
    expect(mocks.loadAdaptiveIdeasContext).not.toHaveBeenCalled();
  });

  it("loads and renders the instruction when enabled", async () => {
    process.env.FEATURE_CONTENT_SEASONAL_V1 = "true";
    mocks.loadAdaptiveIdeasContext.mockResolvedValue(
      contextFixture({ seasonalTriggers: ["Autumn season: cosy specials."] }),
    );
    const result = await loadTimelyContextInstruction({
      database,
      workspaceId: "ws",
      brandId: "br",
    });
    expect(result).toContain("Autumn season");
  });

  it("fails safe to null when context loading throws", async () => {
    process.env.FEATURE_CONTENT_SEASONAL_V1 = "true";
    mocks.loadAdaptiveIdeasContext.mockRejectedValue(new Error("db down"));
    const result = await loadTimelyContextInstruction({
      database,
      workspaceId: "ws",
      brandId: "br",
    });
    expect(result).toBeNull();
  });
});