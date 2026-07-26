import {
  contextCategories,
  type ContextCategory,
  type ContextSignal,
} from "../types";

export function enabledContextPriorities(
  preferences: Array<{
    category: string;
    enabled: boolean;
    priority: number;
  }>,
) {
  const allowed = new Set<string>(contextCategories);
  const priorities = new Map<ContextCategory, number>();
  for (const preference of preferences) {
    const category = preference.category.toUpperCase();
    if (preference.enabled && allowed.has(category))
      priorities.set(category as ContextCategory, preference.priority);
  }
  return priorities;
}

export function calendarScopeMatches(
  event: {
    country_code: string | null;
    subdivision_codes: string[];
    hemisphere: string | null;
  },
  location: {
    country_code: string;
    subdivision_code: string | null;
  },
  hemisphere: "NORTHERN" | "SOUTHERN" | null,
) {
  if (event.country_code && event.country_code !== location.country_code)
    return false;
  if (
    event.subdivision_codes.length &&
    (!location.subdivision_code ||
      !event.subdivision_codes.includes(location.subdivision_code))
  )
    return false;
  return !event.hemisphere || event.hemisphere === hemisphere;
}

export function matchingSportsInterests<
  T extends {
    sport: string;
    provider: string;
    provider_entity_id: string;
    priority: number;
  },
>(
  event: {
    sport: string;
    provider: string;
    provider_entity_ids: string[];
  },
  interests: T[],
) {
  return interests.filter(
    (interest) =>
      interest.sport === event.sport &&
      interest.provider === event.provider &&
      event.provider_entity_ids.includes(interest.provider_entity_id),
  );
}

export function rankAndDedupeSignals(
  signals: ContextSignal[],
  limit?: number,
): ContextSignal[] {
  const deduplicated = new Map<string, ContextSignal>();
  for (const signal of signals) {
    const key = [
      signal.category,
      signal.title.trim().toLowerCase(),
      signal.startsAt.slice(0, 10),
    ].join(":");
    const existing = deduplicated.get(key);
    if (
      !existing ||
      signal.relevancePriority > existing.relevancePriority ||
      (signal.relevancePriority === existing.relevancePriority &&
        signal.observedAt > existing.observedAt)
    ) {
      deduplicated.set(key, signal);
    }
  }

  const ranked = [...deduplicated.values()].sort((left, right) => {
    if (right.relevancePriority !== left.relevancePriority)
      return right.relevancePriority - left.relevancePriority;
    const now = Date.now();
    const distance = (signal: ContextSignal) => {
      const starts = new Date(signal.startsAt).getTime();
      const ends = signal.endsAt
        ? new Date(signal.endsAt).getTime()
        : starts + 24 * 60 * 60 * 1000;
      if (starts <= now && ends >= now) return 0;
      return Math.abs(starts - now);
    };
    const timeDifference = distance(left) - distance(right);
    if (timeDifference) return timeDifference;
    return left.title.localeCompare(right.title);
  });
  return typeof limit === "number" ? ranked.slice(0, limit) : ranked;
}
