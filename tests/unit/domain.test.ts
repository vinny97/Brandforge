import { describe, expect, it } from "vitest";
import {
  generatedCreativeBriefSchema,
  hexColourSchema,
} from "@/lib/domain/schemas";
import {
  assertWithinGenerationLimit,
  calculateNextVersionNumber,
  canTransitionProject,
  roleIsAllowed,
} from "@/lib/domain/policies";
import { outputDimensions } from "@/lib/domain/types";

const validBrief = {
  objective: "Increase weekday visits",
  intendedAudience: "Local workers and students",
  headline: "Your 3pm reset, poured.",
  supportingCopy: "A quiet table and a very good flat white.",
  callToAction: "Drop in today",
  caption: "Make the afternoon yours.",
  hashtags: ["#CanalStreetCoffee"],
  visualConcept: "Warm editorial coffee moment",
  imageSubject: "Ceramic coffee cup in window light",
  compositionDirection: "Cup on the right with negative space",
  imagePrompt:
    "Editorial coffee photography with no text, no logo and no watermark",
  exclusions: ["text", "logos"],
  templateFamily: "bold-headline",
};

describe("creative domain validation", () => {
  it("accepts validated structured creative output", () =>
    expect(generatedCreativeBriefSchema.parse(validBrief)).toEqual(validBrief));
  it("rejects overlong headlines and malformed colours", () => {
    expect(() =>
      generatedCreativeBriefSchema.parse({
        ...validBrief,
        headline: "x".repeat(91),
      }),
    ).toThrow();
    expect(hexColourSchema.safeParse("brown").success).toBe(false);
  });
  it("maps exact platform dimensions", () =>
    expect(outputDimensions).toEqual({
      INSTAGRAM_SQUARE: { width: 1080, height: 1080 },
      INSTAGRAM_PORTRAIT: { width: 1080, height: 1350 },
      INSTAGRAM_STORY: { width: 1080, height: 1920 },
      FACEBOOK_LANDSCAPE: { width: 1200, height: 630 },
    }));
});

describe("authorization, limits and versioning", () => {
  it("enforces workspace roles", () => {
    expect(roleIsAllowed("EDITOR", ["OWNER", "ADMIN", "EDITOR"])).toBe(true);
    expect(roleIsAllowed("VIEWER", ["OWNER", "ADMIN", "EDITOR"])).toBe(false);
  });
  it("enforces generation limits", () =>
    expect(() => assertWithinGenerationLimit(5, 5)).toThrow(
      "generation limit",
    ));
  it("allows only declared status transitions", () => {
    expect(canTransitionProject("QUEUED", "PLANNING")).toBe(true);
    expect(canTransitionProject("READY", "QUEUED")).toBe(false);
  });
  it("calculates the next immutable version", () =>
    expect(
      calculateNextVersionNumber([
        { version_number: 3 },
        { version_number: 1 },
      ]),
    ).toBe(4));
});
