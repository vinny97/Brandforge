export const SOCIAL_POST_STATUSES = [
  "DRAFT",
  "NEEDS_APPROVAL",
  "APPROVED",
  "SCHEDULED",
  "PUBLISHING",
  "PUBLISHED",
  "FAILED",
  "CANCELLED",
] as const;

export type SocialPostStatus = (typeof SOCIAL_POST_STATUSES)[number];

export const postStatusCopy: Record<
  SocialPostStatus,
  {
    label: string;
    tone: "neutral" | "warning" | "success" | "danger" | "accent";
  }
> = {
  DRAFT: { label: "Draft", tone: "neutral" },
  NEEDS_APPROVAL: { label: "Needs approval", tone: "warning" },
  APPROVED: { label: "Approved", tone: "accent" },
  SCHEDULED: { label: "Scheduled", tone: "accent" },
  PUBLISHING: { label: "Publishing", tone: "warning" },
  PUBLISHED: { label: "Published", tone: "success" },
  FAILED: { label: "Needs attention", tone: "danger" },
  CANCELLED: { label: "Cancelled", tone: "neutral" },
};

function partsInTimeZone(date: Date, timeZone: string) {
  const values = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  return Object.fromEntries(values.map((part) => [part.type, part.value]));
}

export function zonedDateTimeToUtc(value: string, timeZone: string) {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/);
  if (!match) throw new Error("Choose a valid date and time.");
  const [, year, month, day, hour, minute] = match;
  const target = Date.UTC(+year, +month - 1, +day, +hour, +minute, 0);
  let guess = target;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const parts = partsInTimeZone(new Date(guess), timeZone);
    const shown = Date.UTC(
      +parts.year,
      +parts.month - 1,
      +parts.day,
      +parts.hour,
      +parts.minute,
      +parts.second,
    );
    guess += target - shown;
  }
  return new Date(guess);
}

export function formatDateKey(date: Date, timeZone: string) {
  const parts = partsInTimeZone(date, timeZone);
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function toDateTimeLocal(value: string | Date, timeZone: string) {
  const parts = partsInTimeZone(
    typeof value === "string" ? new Date(value) : value,
    timeZone,
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

export function formatInTimeZone(
  value: string | Date,
  timeZone: string,
  options: Intl.DateTimeFormatOptions,
) {
  return new Intl.DateTimeFormat("en-GB", { timeZone, ...options }).format(
    typeof value === "string" ? new Date(value) : value,
  );
}

export function nextScheduleSlot(input: {
  scheduleDays: number[];
  defaultPostTime: string;
  timeZone: string;
  occupied?: string[];
  after?: Date;
}) {
  const after = input.after ?? new Date();
  const occupied = new Set(
    (input.occupied ?? []).map((value) =>
      formatDateKey(new Date(value), input.timeZone),
    ),
  );
  const localParts = partsInTimeZone(after, input.timeZone);
  const cursor = new Date(
    Date.UTC(+localParts.year, +localParts.month - 1, +localParts.day),
  );
  const [hour = "09", minute = "00"] = input.defaultPostTime.split(":");
  for (let offset = 0; offset < 45; offset += 1) {
    const candidate = new Date(cursor);
    candidate.setUTCDate(candidate.getUTCDate() + offset);
    if (!input.scheduleDays.includes(candidate.getUTCDay())) continue;
    const dateKey = candidate.toISOString().slice(0, 10);
    if (occupied.has(dateKey)) continue;
    const slot = zonedDateTimeToUtc(
      `${dateKey}T${hour.padStart(2, "0")}:${minute.padStart(2, "0")}`,
      input.timeZone,
    );
    if (slot.getTime() > after.getTime() + 15 * 60 * 1000) return slot;
  }
  throw new Error("No publishing slot is available in the next 45 days.");
}

export function monthGrid(year: number, monthIndex: number) {
  const first = new Date(Date.UTC(year, monthIndex, 1));
  const gridStart = new Date(first);
  gridStart.setUTCDate(1 - first.getUTCDay());
  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(gridStart);
    date.setUTCDate(gridStart.getUTCDate() + index);
    return date;
  });
}
