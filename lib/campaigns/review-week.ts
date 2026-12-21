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

/** Resolve a Monday date from a review email in the workspace's timezone. */
export function selectedReviewWeek(key: string | undefined, zone: string) {
  if (!key || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return null;
  const monday = new Date(key + "T12:00:00Z");
  if (monday.getUTCDay() !== 1 || monday.toISOString().slice(0, 10) !== key)
    return null;
  return reviewWeek(zonedDateTimeToUtc(key + "T12:00", zone), zone);
}

export function nextReviewWeek(now: Date, zone: string) {
  const day = new Date(formatDateKey(now, zone) + "T12:00:00Z");
  const daysUntilMonday = (8 - day.getUTCDay()) % 7 || 7;
  day.setUTCDate(day.getUTCDate() + daysUntilMonday);
  return selectedReviewWeek(day.toISOString().slice(0, 10), zone)!;
}
