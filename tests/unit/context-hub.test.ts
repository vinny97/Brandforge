import { describe, expect, it } from "vitest";
import {
  buildCalendarMaterial,
  hemisphereForLatitude,
} from "@/lib/context-hub/calendar-data";
import {
  calendarScopeMatches,
  enabledContextPriorities,
  matchingSportsInterests,
  rankAndDedupeSignals,
} from "@/lib/context-hub/relevance/relevance-engine";
import { weatherCodeLabel } from "@/lib/context-hub/providers/weather-provider";
import type { ContextSignal } from "@/lib/context-hub/types";

function signal(
  values: Partial<ContextSignal> & Pick<ContextSignal, "id" | "title">,
): ContextSignal {
  const { id, title, ...overrides } = values;
  return {
    id,
    category: "HOLIDAYS",
    type: "HOLIDAY",
    title,
    startsAt: "2026-12-25T00:00:00.000Z",
    endsAt: null,
    timezone: "Europe/London",
    facts: {},
    source: "TEST",
    observedAt: "2026-07-26T00:00:00.000Z",
    expiresAt: "2026-08-02T00:00:00.000Z",
    relevancePriority: 30,
    matchReasons: [],
    freshness: {
      provider: "TEST",
      observedAt: "2026-07-26T00:00:00.000Z",
      expiresAt: "2026-08-02T00:00:00.000Z",
      stale: false,
    },
    ...overrides,
  };
}

describe("Context Hub deterministic rules", () => {
  it("uses latitude to select a hemisphere and omits equatorial seasons", () => {
    expect(hemisphereForLatitude(51.5072)).toBe("NORTHERN");
    expect(hemisphereForLatitude(-33.8688)).toBe("SOUTHERN");
    expect(hemisphereForLatitude(1.3521)).toBeNull();
  });

  it("materializes weekends, seasons and core marketing moments", () => {
    const material = buildCalendarMaterial(
      new Date("2026-07-26T10:00:00.000Z"),
      [2026],
    );
    expect(
      material.some(
        (event) =>
          event.eventType === "WEEKEND" && event.facts.date === "2026-07-26",
      ),
    ).toBe(true);
    expect(
      material.some(
        (event) =>
          event.eventType === "SEASON" &&
          event.name === "Summer" &&
          event.hemisphere === "NORTHERN",
      ),
    ).toBe(true);
    expect(
      material.some(
        (event) =>
          event.eventType === "MARKETING_MOMENT" &&
          event.name === "Black Friday",
      ),
    ).toBe(true);
  });

  it("normalizes provider weather codes without AI", () => {
    expect(weatherCodeLabel(0)).toBe("Clear");
    expect(weatherCodeLabel(65)).toBe("Rain");
    expect(weatherCodeLabel(95)).toBe("Thunderstorms");
  });

  it("deduplicates equivalent facts and ranks preference before proximity", () => {
    const ranked = rankAndDedupeSignals([
      signal({
        id: "low",
        title: "Christmas",
        relevancePriority: 20,
        observedAt: "2026-07-25T00:00:00.000Z",
      }),
      signal({
        id: "fresh",
        title: "Christmas",
        relevancePriority: 40,
        observedAt: "2026-07-26T00:00:00.000Z",
      }),
      signal({
        id: "near",
        title: "Saturday",
        startsAt: "2026-07-27T00:00:00.000Z",
        relevancePriority: 30,
      }),
    ]);
    expect(ranked.map((item) => item.id)).toEqual(["fresh", "near"]);
  });

  it("disables unknown legacy categories and respects explicit opt-outs", () => {
    const priorities = enabledContextPriorities([
      { category: "WEATHER", enabled: false, priority: 5 },
      { category: "Autumn", enabled: true, priority: 5 },
      { category: "HOLIDAYS", enabled: true, priority: 3 },
    ]);
    expect(priorities.has("WEATHER")).toBe(false);
    expect(priorities.has("HOLIDAYS")).toBe(true);
    expect(priorities.size).toBe(1);
  });

  it("matches calendar facts by country, subdivision and hemisphere", () => {
    const location = {
      country_code: "GB",
      subdivision_code: "GB-SCT",
    };
    expect(
      calendarScopeMatches(
        {
          country_code: "GB",
          subdivision_codes: ["GB-SCT"],
          hemisphere: "NORTHERN",
        },
        location,
        "NORTHERN",
      ),
    ).toBe(true);
    expect(
      calendarScopeMatches(
        {
          country_code: "US",
          subdivision_codes: [],
          hemisphere: null,
        },
        location,
        "NORTHERN",
      ),
    ).toBe(false);
  });

  it("requires a named sports interest rather than a broad sport match", () => {
    const interests = [
      {
        sport: "FOOTBALL",
        provider: "THESPORTSDB",
        provider_entity_id: "arsenal",
        priority: 5,
      },
    ];
    expect(
      matchingSportsInterests(
        {
          sport: "FOOTBALL",
          provider: "THESPORTSDB",
          provider_entity_ids: ["arsenal", "premier-league"],
        },
        interests,
      ),
    ).toHaveLength(1);
    expect(
      matchingSportsInterests(
        {
          sport: "FOOTBALL",
          provider: "THESPORTSDB",
          provider_entity_ids: ["liverpool"],
        },
        interests,
      ),
    ).toHaveLength(0);
  });
});
