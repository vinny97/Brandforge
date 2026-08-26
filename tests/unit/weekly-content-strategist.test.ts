import { describe, expect, it } from "vitest";
import {
  planWeeklyContent,
  validateWeeklyContentPlan,
} from "@/lib/content/weekly-content-strategist";

describe("weekly content strategist", () => {
  it("creates a varied, evidence-safe local hospitality week", () => {
    const plan = planWeeklyContent({
      brandName: "Treat Street",
      businessType: "LOCAL_HOSPITALITY",
      productsOrServices: ["desserts and milkshakes"],
      audience: "local dessert lovers",
      postCount: 7,
    });

    expect(plan.directions).toHaveLength(7);
    expect(plan.directions.map((item) => item.pillar)).not.toContain("PROVE");
    expect(plan.validation).toEqual({ valid: true, issues: [] });
    expect(
      plan.directions.filter((item) => item.commercialIntensity === "HIGH"),
    ).toHaveLength(1);
  });

  it("uses proof only when the proof is explicitly verified", () => {
    const plan = planWeeklyContent({
      brandName: "Northstar",
      businessType: "SAAS",
      productsOrServices: ["team planning software"],
      evidence: [
        {
          kind: "CUSTOMER_QUOTE",
          statement: "A confirmed customer quote",
          verified: true,
        },
        { kind: "RESULT", statement: "An unverified claim", verified: false },
      ],
    });
    const proof = plan.directions.find((item) => item.pillar === "PROVE");

    expect(proof?.permittedEvidence).toEqual([
      {
        kind: "CUSTOMER_QUOTE",
        statement: "A confirmed customer quote",
        verified: true,
      },
    ]);
    expect(plan.validation.valid).toBe(true);
  });

  it("moves recent pillars later without duplicating adjacent themes", () => {
    const plan = planWeeklyContent({
      brandName: "Glow Goods",
      businessType: "ECOMMERCE",
      productsOrServices: ["skincare"],
      recentPillars: ["SHOW", "EDUCATE", "PERSONALISE"],
      postCount: 5,
    });

    expect(plan.directions[0].pillar).not.toBe("SHOW");
    expect(plan.directions[0].pillar).not.toBe("EDUCATE");
    expect(validateWeeklyContentPlan(plan.directions).valid).toBe(true);
  });
});
