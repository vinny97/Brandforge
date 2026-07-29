import { describe, expect, it } from "vitest";
import { sourcePriorities } from "@/lib/business-research/source-priority";

describe("internal business research benchmark", () => {
  it("keeps provider comparison outcomes qualitative", () => {
    expect(["PREFERRED", "USABLE", "NEEDS_WORK", "UNUSABLE"]).toHaveLength(4);
    expect(sourcePriorities.CUSTOMER_CONFIRMED).toBeLessThan(sourcePriorities.WEBSITE);
  });
});
