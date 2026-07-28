import { scheduleDaysForFrequency } from "@/lib/content/post-service";
import {
  formatDateKey,
  nextScheduleSlot,
  toDateTimeLocal,
} from "@/lib/content/scheduling";

export type ScheduleRecord = {
  scheduledFor: string;
  localScheduleKey: string;
  status: string;
  userModifiedAt?: string | null;
};

function boundedPostsPerWeek(value: unknown) {
  const number = Number(value);
  return Number.isInteger(number) && number >= 1 && number <= 7 ? number : 3;
}

function validTime(value: unknown): value is string {
  return typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

/**
 * Produces recurrence candidates without changing existing slots. Existing
 * moved or skipped rows keep their identity, so a later scheduler run never
 * overwrites a person’s schedule decision.
 */
export function planRecurringSlotCandidates(input: {
  cadence: Record<string, unknown> | null;
  timezone: string;
  existing: ScheduleRecord[];
  accountOccupied: string[];
  now?: Date;
  horizonDays?: number;
}) {
  const now = input.now ?? new Date();
  const horizonDays = input.horizonDays ?? 14;
  const horizonEnd = new Date(now.getTime() + horizonDays * 86_400_000);
  const cadence = input.cadence ?? {};
  const postsPerWeek = boundedPostsPerWeek(cadence.postsPerWeek);
  const daysOfWeek = Array.isArray(cadence.daysOfWeek)
    ? cadence.daysOfWeek.filter(
        (day): day is number => Number.isInteger(day) && day >= 0 && day <= 6,
      )
    : scheduleDaysForFrequency(postsPerWeek);
  const localTimes = Array.isArray(cadence.localTimes)
    ? cadence.localTimes.filter(validTime)
    : [];
  const times = localTimes.length ? localTimes : ["10:00"];
  const target = Math.max(1, Math.ceil((postsPerWeek * horizonDays) / 7));
  const counted = input.existing.filter(
    (slot) =>
      !["SKIPPED", "CANCELLED"].includes(slot.status) &&
      new Date(slot.scheduledFor).getTime() >= now.getTime() &&
      new Date(slot.scheduledFor).getTime() <= horizonEnd.getTime(),
  );
  const protectedKeys = new Set(
    input.existing.map((slot) => slot.localScheduleKey),
  );
  const occupied = [
    ...input.accountOccupied,
    ...counted.map((slot) => slot.scheduledFor),
    // A deliberate skip keeps that day clear; do not immediately recreate the
    // same cadence slot with a new local key.
    ...input.existing
      .filter((slot) => slot.status === "SKIPPED")
      .map((slot) => slot.scheduledFor),
  ];
  const candidates: Array<{ scheduledFor: Date; localScheduleKey: string }> =
    [];
  let after = now;
  let attempts = 0;
  while (counted.length + candidates.length < target && attempts < 45) {
    const time = times[(counted.length + candidates.length) % times.length];
    const scheduledFor = nextScheduleSlot({
      scheduleDays: daysOfWeek.length
        ? daysOfWeek
        : scheduleDaysForFrequency(postsPerWeek),
      defaultPostTime: time,
      timeZone: input.timezone,
      occupied,
      after,
    });
    attempts += 1;
    if (scheduledFor.getTime() > horizonEnd.getTime()) break;
    const localScheduleKey = `recurring:${toDateTimeLocal(scheduledFor, input.timezone)}`;
    after = scheduledFor;
    if (protectedKeys.has(localScheduleKey)) continue;
    protectedKeys.add(localScheduleKey);
    occupied.push(scheduledFor.toISOString());
    candidates.push({ scheduledFor, localScheduleKey });
  }
  return {
    candidates,
    postsPerWeek,
    target,
    horizonEnd,
    occupiedLocalDates: new Set(
      occupied.map((value) => formatDateKey(new Date(value), input.timezone)),
    ),
  };
}
