import { describe, expect, it } from "vitest";
import {
  parseBillingIntervalQuery,
  parsePaidPlanQuery,
} from "@/lib/billing/plans";

describe("signup plan and billing query parsing", () => {
  it("parses plan case-insensitively and falls back to STARTER", () => {
    expect(parsePaidPlanQuery("GROWTH")).toBe("GROWTH");
    expect(parsePaidPlanQuery("growth")).toBe("GROWTH");
    expect(parsePaidPlanQuery("  Growth  ")).toBe("GROWTH");
    expect(parsePaidPlanQuery("starter")).toBe("STARTER");
    expect(parsePaidPlanQuery("FREE")).toBe("STARTER");
    expect(parsePaidPlanQuery(undefined)).toBe("STARTER");
  });

  it("accepts both billing= and interval= case-insensitively", () => {
    expect(parseBillingIntervalQuery("annual", undefined)).toBe("ANNUAL");
    expect(parseBillingIntervalQuery("ANNUAL", undefined)).toBe("ANNUAL");
    expect(parseBillingIntervalQuery(undefined, "annual")).toBe("ANNUAL");
    expect(parseBillingIntervalQuery(undefined, "monthly")).toBe("MONTHLY");
    expect(parseBillingIntervalQuery("monthly", "annual")).toBe("MONTHLY");
    expect(parseBillingIntervalQuery(undefined, undefined)).toBe("MONTHLY");
  });
});
