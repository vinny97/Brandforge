import { describe, expect, it } from "vitest";

import { fallbackCompetitorSuggestions } from "@/lib/creative-intelligence/competitor-suggestions";
import {
  isPatternBlocked,
  parseCreativePatternPreferences,
  withBlockedPattern,
  withoutBlockedPattern,
} from "@/lib/creative-intelligence/preferences";
import { classifyCreativePatternFamily } from "@/lib/creative-intelligence/service";

describe("creative pattern family classification", () => {
  it("maps educational numbered hooks to the numbered educational family", () => {
    expect(
      classifyCreativePatternFamily({
        objective: "EDUCATION",
        hookType: "numbered list",
        hookFormula: "3 reasons your [problem] keeps happening",
        layoutStyle: ["hook slide", "step list"],
      }),
    ).toBe("NUMBERED_EDUCATIONAL");
  });

  it("maps social proof signals to testimonial patterns", () => {
    expect(
      classifyCreativePatternFamily({
        objective: "SOCIAL_PROOF",
        proofMechanism: "customer testimonial",
        primaryAngle: "verified result",
        layoutStyle: [],
      }),
    ).toBe("TESTIMONIAL_PROOF");
  });

  it("maps offer language to announcement patterns", () => {
    expect(
      classifyCreativePatternFamily({
        objective: "PROMOTION",
        hookType: "limited offer",
        layoutStyle: [],
      }),
    ).toBe("OFFER_ANNOUNCEMENT");
  });
});

describe("creative pattern preferences", () => {
  it("parses blocked pattern ids and families", () => {
    const preferences = parseCreativePatternPreferences({
      blockedPatternIds: ["11111111-1111-1111-1111-111111111111"],
      blockedFamilies: ["comparison"],
    });
    expect(preferences.blockedFamilies).toEqual(["COMPARISON"]);
    expect(
      isPatternBlocked(preferences, {
        patternId: "11111111-1111-1111-1111-111111111111",
      }),
    ).toBe(true);
    expect(
      isPatternBlocked(preferences, {
        patternId: "22222222-2222-2222-2222-222222222222",
        family: "COMPARISON",
      }),
    ).toBe(true);
  });

  it("adds and removes blocked patterns", () => {
    const patternId = "33333333-3333-3333-3333-333333333333";
    const blocked = withBlockedPattern(parseCreativePatternPreferences({}), patternId);
    expect(isPatternBlocked(blocked, { patternId })).toBe(true);
    expect(
      isPatternBlocked(withoutBlockedPattern(blocked, patternId), { patternId }),
    ).toBe(false);
  });
});

describe("competitor suggestion fallbacks", () => {
  it("keeps a non-customer placeholder shape without inventing Meta page ids", () => {
    const suggestions = fallbackCompetitorSuggestions({
      businessName: "Canal Street Coffee",
      industry: "cafe",
      targetAudience: "local commuters",
      countryCode: "GB",
    });
    expect(suggestions).toHaveLength(3);
    expect(suggestions.every((item) => item.customerStatus === "PROPOSED")).toBe(
      true,
    );
    expect(suggestions.every((item) => !item.metaPageId)).toBe(true);
    expect(suggestions[0]?.similarityReason.toLowerCase()).toContain("cafe");
  });
});
