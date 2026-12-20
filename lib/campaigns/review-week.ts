import { formatDateKey, zonedDateTimeToUtc } from "@/lib/content/scheduling";

export function reviewWeek(now: Date, zone: string) {
  const day = new Date(formatDateKey(now, zone) + "T00:00:00Z");
  day.setUTCDate(day.getUTCDate() + 1 - day.getUTCDay());
  const key = day.toISOString().slice(0, 10);
  day.setUTCDate(day.getUTCDate() + 7);
  return {
    key,
    start: zonedDateTimeToUtc(key + "T00:00", zone).toISOString(),
    end: zonedDateTimeToUtc(
      day.toISOString().slice(0, 10) + "T00:00",
      zone,
    ).toISOString(),
  };
}

/** Stable batch identity for a brand's Monday–Sunday publishing week. */
export function weeklyBatchKey(
  workspaceId: string,
  brandId: string,
  weekKey: string,
) {
  return `${workspaceId}:${brandId}:${weekKey}`;
}
