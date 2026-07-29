import { describe, expect, it } from "vitest";
import { shouldReplaceBusinessFact } from "@/lib/business-research/source-priority";

describe("business source priority", () => {
  it("protects customer-confirmed values from website and inference updates", () => {
    expect(shouldReplaceBusinessFact({ current: "CUSTOMER_CONFIRMED", proposed: "WEBSITE" })).toBe(false);
    expect(shouldReplaceBusinessFact({ current: "CUSTOMER_CONFIRMED", proposed: "AI_INFERENCE" })).toBe(false);
  });

  it("allows connected official data to improve public social discoveries", () => {
    expect(shouldReplaceBusinessFact({ current: "CONFIRMED_PUBLIC_SOCIAL", proposed: "CONNECTED_OFFICIAL_API" })).toBe(true);
  });
});
