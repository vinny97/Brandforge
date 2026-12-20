import { describe, expect, it } from "vitest";
import { reviewWeek, weeklyBatchKey } from "@/lib/campaigns/review-week";

describe("weekly review", () => {
  it("keeps Sunday's batch available on Monday across a DST change", () => {
    const sunday = reviewWeek(
      new Date("2026-03-22T14:00:00Z"),
      "Europe/London",
    );
    expect(sunday).toEqual({
      key: "2026-03-23",
      start: "2026-03-23T00:00:00.000Z",
      end: "2026-03-29T23:00:00.000Z",
    });
    expect(
      reviewWeek(new Date("2026-03-23T11:00:00Z"), "Europe/London"),
    ).toEqual(sunday);
  });
  it("uses local Saturday until the workspace reaches Sunday", () => {
    expect(
      reviewWeek(new Date("2026-12-20T03:00:00Z"), "America/New_York").key,
    ).toBe("2026-12-14");
    expect(
      reviewWeek(new Date("2026-12-20T05:00:00Z"), "America/New_York").key,
    ).toBe("2026-12-21");
  });
  it("derives a stable batch identity from workspace, brand and week", () => {
    expect(weeklyBatchKey("ws-1", "brand-2", "2026-12-21")).toBe(
      "ws-1:brand-2:2026-12-21",
    );
  });
});
