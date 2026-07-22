import { describe, expect, it } from "vitest";
import {
  formatDateKey,
  monthGrid,
  nextScheduleSlot,
  zonedDateTimeToUtc,
} from "@/lib/content/scheduling";

describe("content scheduling", () => {
  it("converts a London local publishing time across daylight saving", () => {
    expect(
      zonedDateTimeToUtc("2026-07-22T09:00", "Europe/London").toISOString(),
    ).toBe("2026-07-22T08:00:00.000Z");
    expect(
      zonedDateTimeToUtc("2026-12-22T09:00", "Europe/London").toISOString(),
    ).toBe("2026-12-22T09:00:00.000Z");
  });

  it("chooses an unoccupied configured day", () => {
    const slot = nextScheduleSlot({
      scheduleDays: [1, 3, 5],
      defaultPostTime: "09:00",
      timeZone: "Europe/London",
      after: new Date("2026-07-20T10:00:00.000Z"),
      occupied: ["2026-07-22T08:00:00.000Z"],
    });
    expect(formatDateKey(slot, "Europe/London")).toBe("2026-07-24");
  });

  it("builds a complete six-week month grid", () => {
    const days = monthGrid(2026, 6);
    expect(days).toHaveLength(42);
    expect(days[0].toISOString().slice(0, 10)).toBe("2026-06-28");
    expect(days[41].toISOString().slice(0, 10)).toBe("2026-08-08");
  });
});
