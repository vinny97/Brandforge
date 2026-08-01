import { describe, expect, it } from "vitest";
import {
  assignPlanVariety,
  creativeVarietyAssignmentFromInstructions,
  scoreCreativeVariety,
  selectivelyReplaceConflictingAssignments,
  validateCreativeMix,
} from "@/lib/creatives/strategy";

describe("creative variety policy", () => {
  it("parses a bounded plan assignment for production generation", () => {
    expect(
      creativeVarietyAssignmentFromInstructions(
        "Autopilot. Creative variety assignment: format=checklist; pillar=Educate; hook=question; cta=save; narrative=educational_list; output=instagram_carousel.",
      ),
    ).toEqual({
      creativeFormat: "checklist",
      contentPillar: "Educate",
      hookStyle: "question",
      ctaType: "save",
      narrativeType: "educational_list",
      platformOutputFormat: "instagram_carousel",
    });
    expect(
      creativeVarietyAssignmentFromInstructions(
        "Creative variety assignment: format=not-a-real-format; pillar=Educate.",
      ),
    ).toBeUndefined();
  });

  it("penalises format, template, and asset repetition", () =>
    expect(
      scoreCreativeVariety(
        { creativeFormat: "asset_led", templateId: "a", assetIds: ["x"] },
        [{ creativeFormat: "asset_led", templateId: "a", assetIds: ["x"] }],
      ),
    ).toBeLessThan(1));

  it("prevents typography-heavy weekly plans", () =>
    expect(
      validateCreativeMix([
        { creativeFormat: "typography" },
        { creativeFormat: "typography" },
        { creativeFormat: "typography" },
        { creativeFormat: "asset_led" },
      ]).issues,
    ).toContain("TYPOGRAPHY_OVER_REPRESENTED"));

  it("assigns and validates a coordinated five-post Instagram mix", () => {
    const plan = assignPlanVariety({
      count: 5,
      platform: "INSTAGRAM",
      goals: ["Educate", "Build trust", "Convert"],
    });

    expect(plan).toHaveLength(5);
    expect(
      new Set(plan.map((item) => item.creativeFormat)).size,
    ).toBeGreaterThan(2);
    expect(plan.map((item) => item.platformOutputFormat)).toContain(
      "instagram_carousel",
    );
    expect(validateCreativeMix(plan).valid).toBe(true);
  });

  it("selectively replaces only entries that exceed repetition limits", () => {
    const repeated = Array.from({ length: 4 }, (_, index) => ({
      index,
      creativeFormat: "asset_led" as const,
      platformOutputFormat: "single_image" as const,
      narrativeType: "problem_solution",
      contentPillar: "Educate",
      hookStyle: "direct",
      ctaType: "learn",
    }));
    const replacements = assignPlanVariety({
      count: 4,
      platform: "INSTAGRAM",
      goals: ["Educate", "Build trust"],
    });
    const result = selectivelyReplaceConflictingAssignments({
      plan: repeated,
      replacements,
    });

    expect(result[0]).toEqual(repeated[0]);
    expect(result[1]).toEqual(repeated[1]);
    expect(result[2]).toEqual(replacements[2]);
    expect(result[3]).toEqual(replacements[3]);
  });
});
