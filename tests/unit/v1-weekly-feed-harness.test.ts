import { describe, expect, it } from "vitest";
import {
  planWeeklyContent,
  type WeeklyBusinessType,
} from "@/lib/content/weekly-content-strategist";
import { resolveV1CreativeRoute } from "@/lib/creatives/v1-route-policy";

type FeedFixture = {
  name: string;
  businessType: WeeklyBusinessType;
  offering: string;
  hasStrongCustomerAsset: boolean;
  evidence?: Array<{
    kind:
      | "CUSTOMER_QUOTE"
      | "RESULT"
      | "STATISTIC"
      | "PRODUCT"
      | "SERVICE"
      | "LOCATION"
      | "SCREENSHOT"
      | "EVENT"
      | "OFFER";
    statement: string;
    verified?: boolean;
  }>;
};

const fixtures: FeedFixture[] = [
  {
    name: "Treat Street",
    businessType: "LOCAL_HOSPITALITY",
    offering: "desserts and milkshakes",
    hasStrongCustomerAsset: true,
    evidence: [
      { kind: "LOCATION", statement: "Milton Keynes venue", verified: true },
    ],
  },
  {
    name: "Glow Goods",
    businessType: "ECOMMERCE",
    offering: "refillable skincare",
    hasStrongCustomerAsset: true,
    evidence: [
      {
        kind: "PRODUCT",
        statement: "Refillable skincare products",
        verified: true,
      },
    ],
  },
  {
    name: "Northstar",
    businessType: "SAAS",
    offering: "team planning software",
    hasStrongCustomerAsset: true,
    evidence: [
      {
        kind: "SCREENSHOT",
        statement: "Verified product screenshot",
        verified: true,
      },
    ],
  },
  {
    name: "Hearth & Home",
    businessType: "LOCAL_SERVICE",
    offering: "home renovation consultations",
    hasStrongCustomerAsset: false,
    evidence: [
      {
        kind: "CUSTOMER_QUOTE",
        statement: "Confirmed customer quote",
        verified: true,
      },
      {
        kind: "SERVICE",
        statement: "Renovation consultations",
        verified: true,
      },
    ],
  },
  {
    name: "Clear Ledger",
    businessType: "PROFESSIONAL_SERVICE",
    offering: "small-business accounting support",
    hasStrongCustomerAsset: false,
    evidence: [
      { kind: "SERVICE", statement: "Accounting support", verified: true },
    ],
  },
];

describe("V1 weekly feed harness", () => {
  it.each(fixtures)("creates a safe seven-post feed for $name", (fixture) => {
    const weekly = planWeeklyContent({
      brandName: fixture.name,
      businessType: fixture.businessType,
      productsOrServices: [fixture.offering],
      evidence: fixture.evidence,
      postCount: 7,
    });
    const routes = weekly.directions.map((direction) =>
      resolveV1CreativeRoute({
        direction,
        hasStrongCustomerAsset: fixture.hasStrongCustomerAsset,
        hasVerifiedOffer: fixture.evidence?.some(
          (item) => item.kind === "OFFER" && item.verified === true,
        ),
        hasVerifiedProof: fixture.evidence?.some(
          (item) =>
            item.verified === true &&
            ["CUSTOMER_QUOTE", "RESULT", "STATISTIC"].includes(item.kind),
        ),
        hasImejisLayout: true,
        aiCreativeEnabled: false,
      }),
    );

    expect(weekly.validation).toEqual({ valid: true, issues: [] });
    expect(routes).toHaveLength(7);
    expect(
      routes.filter((route) => route.route === "AI_CREATIVE"),
    ).toHaveLength(0);
    expect(
      routes.filter(
        (route) => route.requiresVerifiedEvidence && route.aiAllowed,
      ),
    ).toHaveLength(0);
    expect(
      new Set(weekly.directions.map((direction) => direction.pillar)).size,
    ).toBeGreaterThanOrEqual(5);
  });
});
