import { describe, expect, it } from "vitest";
import { toComposioUserId } from "@/lib/social/composio";
import {
  brandMotionPropsSchema,
  demoBrandMotionProps,
} from "@/remotion/schema";

describe("social connection identity", () => {
  it("namespaces each workspace before sharing an external identity", () => {
    expect(toComposioUserId("11111111-1111-4111-8111-111111111111")).toBe(
      "brandforge:workspace:11111111-1111-4111-8111-111111111111",
    );
  });
});

describe("Remotion input validation", () => {
  it("accepts the deterministic demo composition", () => {
    expect(brandMotionPropsSchema.parse(demoBrandMotionProps)).toEqual(
      demoBrandMotionProps,
    );
  });

  it("rejects invalid brand colours and overlong essential text", () => {
    expect(
      brandMotionPropsSchema.safeParse({
        ...demoBrandMotionProps,
        primaryColour: "brown",
        headline: "x".repeat(91),
      }).success,
    ).toBe(false);
  });
});
