import { describe, expect, it } from "vitest";
import { activeMonthsForRange } from "@/lib/ideas/ideas-service";

describe("activeMonthsForRange", () => {
  it("expands a normal inclusive range", () => {
    expect(activeMonthsForRange(9, 11)).toEqual([9, 10, 11]);
  });

  it("handles the year wrap", () => {
    expect(activeMonthsForRange(11, 2)).toEqual([11, 12, 1, 2]);
  });

  it("handles a single month", () => {
    expect(activeMonthsForRange(12, 12)).toEqual([12]);
  });

  it("handles a full year", () => {
    expect(activeMonthsForRange(1, 12)).toHaveLength(12);
  });

  it("returns empty for invalid or missing input", () => {
    expect(activeMonthsForRange(null, null)).toEqual([]);
    expect(activeMonthsForRange(0, 12)).toEqual([]);
    expect(activeMonthsForRange(1, 13)).toEqual([]);
    expect(activeMonthsForRange(12, 1)).toHaveLength(2); // valid wrap, not invalid
  });
});
