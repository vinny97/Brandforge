import { describe, expect, it } from "vitest";
import {
  resolveV1CreativeRoute,
  V1_CREATIVE_ROUTES,
} from "@/lib/creatives/v1-route-policy";
import type { WeeklyContentDirection } from "@/lib/content/weekly-content-strategist";

function direction(
  pillar: WeeklyContentDirection["pillar"],
): WeeklyContentDirection {
  return {
    day: 1,
    pillar,
    objective: "Test",
    angle: "Confirmed facts only.",
    commercialIntensity: pillar === "PROMOTE" ? "HIGH" : "LOW",
    evidenceRequired: pillar === "PROVE",
    permittedEvidence: [],
    safetyNotes: [],
  };
}

describe("V1 creative route policy", () => {
  it("defines only the four launch routes", () => {
    expect(V1_CREATIVE_ROUTES).toEqual([
      "PHOTO_ONLY",
      "MINIMAL_BRANDED_PHOTO",
      "SIMPLE_STRUCTURED_GRAPHIC",
      "AI_CREATIVE",
    ]);
  });

  it("keeps verified proof off the AI route", () => {
    const result = resolveV1CreativeRoute({
      direction: direction("PROVE"),
      hasStrongCustomerAsset: true,
      hasVerifiedProof: true,
      hasImejisLayout: true,
      aiCreativeEnabled: true,
      aiVisualIsDecorativeOnly: true,
    });
    expect(result).toMatchObject({
      route: "MINIMAL_BRANDED_PHOTO",
      aiAllowed: false,
      requiresVerifiedEvidence: true,
    });
  });

  it("keeps offers deterministic when there is no real asset", () => {
    expect(
      resolveV1CreativeRoute({
        direction: direction("PROMOTE"),
        hasStrongCustomerAsset: false,
        hasVerifiedOffer: true,
        hasImejisLayout: true,
        aiCreativeEnabled: true,
      }),
    ).toMatchObject({
      route: "SIMPLE_STRUCTURED_GRAPHIC",
      aiAllowed: false,
      requiresImejisLayout: true,
    });
  });

  it("uses the real asset for product or personal posts", () => {
    expect(
      resolveV1CreativeRoute({
        direction: direction("SHOW"),
        hasStrongCustomerAsset: true,
        hasImejisLayout: false,
      }).route,
    ).toBe("PHOTO_ONLY");
  });

  it("permits AI only for feature-flagged decorative education or engagement", () => {
    expect(
      resolveV1CreativeRoute({
        direction: direction("EDUCATE"),
        hasStrongCustomerAsset: false,
        hasImejisLayout: true,
        aiCreativeEnabled: true,
        aiVisualIsDecorativeOnly: true,
      }),
    ).toMatchObject({ route: "AI_CREATIVE", aiAllowed: true });
  });
});
