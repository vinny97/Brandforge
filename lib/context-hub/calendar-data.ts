export type CalendarMaterial = {
  externalId: string;
  eventType: "WEEKEND" | "SEASON" | "MARKETING_MOMENT";
  category: "HOLIDAYS" | "SEASONS" | "MARKETING_MOMENTS";
  name: string;
  startsAt: string;
  endsAt: string | null;
  hemisphere: "NORTHERN" | "SOUTHERN" | null;
  facts: Record<string, unknown>;
};

const isoDate = (date: Date) => date.toISOString().slice(0, 10);
const atUtcMidnight = (date: string) => `${date}T00:00:00.000Z`;

function lastFridayOfNovember(year: number) {
  const date = new Date(Date.UTC(year, 10, 30));
  while (date.getUTCDay() !== 5) date.setUTCDate(date.getUTCDate() - 1);
  return isoDate(date);
}

export function buildCalendarMaterial(
  from: Date,
  years: number[],
): CalendarMaterial[] {
  const material: CalendarMaterial[] = [];
  const weekendCursor = new Date(
    Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()),
  );
  for (let offset = 0; offset < 400; offset += 1) {
    const day = weekendCursor.getUTCDay();
    if (day === 0 || day === 6) {
      const date = isoDate(weekendCursor);
      material.push({
        externalId: `weekend:${date}`,
        eventType: "WEEKEND",
        category: "HOLIDAYS",
        name: day === 6 ? "Saturday" : "Sunday",
        startsAt: atUtcMidnight(date),
        endsAt: null,
        hemisphere: null,
        facts: { date, allDay: true, weekend: true },
      });
    }
    weekendCursor.setUTCDate(weekendCursor.getUTCDate() + 1);
  }

  for (const year of years) {
    const moments = [
      ["new-year", "New Year", `${year}-01-01`, "GLOBAL"],
      ["valentines", "Valentine's Day", `${year}-02-14`, "GLOBAL"],
      ["black-friday", "Black Friday", lastFridayOfNovember(year), "GLOBAL"],
    ] as const;
    for (const [key, name, date, audience] of moments) {
      material.push({
        externalId: `marketing:${key}:${year}`,
        eventType: "MARKETING_MOMENT",
        category: "MARKETING_MOMENTS",
        name,
        startsAt: atUtcMidnight(date),
        endsAt: null,
        hemisphere: null,
        facts: { date, allDay: true, audience },
      });
    }

    const periods = [
      [
        "back-to-school-north",
        "Back to School",
        `${year}-08-15`,
        `${year}-09-15`,
        "NORTHERN",
      ],
      [
        "summer-holidays-north",
        "Summer Holidays",
        `${year}-06-01`,
        `${year}-08-31`,
        "NORTHERN",
      ],
      [
        "back-to-school-south",
        "Back to School",
        `${year}-01-15`,
        `${year}-02-15`,
        "SOUTHERN",
      ],
      [
        "summer-holidays-south",
        "Summer Holidays",
        `${year}-12-01`,
        `${year + 1}-02-28`,
        "SOUTHERN",
      ],
    ] as const;
    for (const [key, name, start, end, hemisphere] of periods) {
      material.push({
        externalId: `marketing:${key}:${year}`,
        eventType: "MARKETING_MOMENT",
        category: "MARKETING_MOMENTS",
        name,
        startsAt: atUtcMidnight(start),
        endsAt: atUtcMidnight(end),
        hemisphere,
        facts: { startDate: start, endDate: end, allDay: true },
      });
    }

    const seasons = [
      ["spring", `${year}-03-01`, `${year}-05-31`, "NORTHERN"],
      ["summer", `${year}-06-01`, `${year}-08-31`, "NORTHERN"],
      ["autumn", `${year}-09-01`, `${year}-11-30`, "NORTHERN"],
      ["winter", `${year}-12-01`, `${year + 1}-02-28`, "NORTHERN"],
      ["autumn", `${year}-03-01`, `${year}-05-31`, "SOUTHERN"],
      ["winter", `${year}-06-01`, `${year}-08-31`, "SOUTHERN"],
      ["spring", `${year}-09-01`, `${year}-11-30`, "SOUTHERN"],
      ["summer", `${year}-12-01`, `${year + 1}-02-28`, "SOUTHERN"],
    ] as const;
    for (const [name, start, end, hemisphere] of seasons) {
      material.push({
        externalId: `season:${hemisphere.toLowerCase()}:${name}:${year}`,
        eventType: "SEASON",
        category: "SEASONS",
        name: `${name[0].toUpperCase()}${name.slice(1)}`,
        startsAt: atUtcMidnight(start),
        endsAt: atUtcMidnight(end),
        hemisphere,
        facts: { startDate: start, endDate: end, allDay: true },
      });
    }
  }
  return material;
}

export function hemisphereForLatitude(
  latitude: number,
): "NORTHERN" | "SOUTHERN" | null {
  if (Math.abs(latitude) < 10) return null;
  return latitude > 0 ? "NORTHERN" : "SOUTHERN";
}
