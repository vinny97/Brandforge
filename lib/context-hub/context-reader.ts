import type { SupabaseClient } from "@supabase/supabase-js";
import { zonedDateTimeToUtc } from "@/lib/content/scheduling";
import { hemisphereForLatitude } from "./calendar-data";
import {
  calendarScopeMatches,
  enabledContextPriorities,
  matchingSportsInterests,
  rankAndDedupeSignals,
} from "./relevance/relevance-engine";
import {
  type ContextCategory,
  type ContextFreshness,
  type ContextResult,
  type ContextSignal,
} from "./types";

type ReadOptions = {
  from?: Date;
  to?: Date;
  providers?: string[];
  limit?: number;
};

const asRows = <T>(value: T[] | null) => value ?? [];

function freshnessFor(signal: {
  provider: string;
  observedAt: string;
  expiresAt: string;
}): ContextFreshness {
  const normalAge =
    signal.provider === "OPEN_METEO"
      ? 6 * 60 * 60 * 1000
      : signal.provider === "THESPORTSDB"
        ? 60 * 60 * 1000
        : 24 * 60 * 60 * 1000;
  return {
    provider: signal.provider,
    observedAt: signal.observedAt,
    expiresAt: signal.expiresAt,
    stale: Date.now() - new Date(signal.observedAt).getTime() > normalAge,
  };
}

function calendarSignalType(eventType: string): ContextSignal["type"] {
  if (eventType === "HOLIDAY") return "HOLIDAY";
  if (eventType === "WEEKEND") return "WEEKEND";
  if (eventType === "SEASON") return "SEASON";
  return "MARKETING_MOMENT";
}

export async function readContextResult(
  database: SupabaseClient,
  brandId: string,
  options: ReadOptions = {},
): Promise<ContextResult> {
  const from = options.from ?? new Date();
  const to = options.to ?? new Date(from.getTime() + 7 * 24 * 60 * 60 * 1000);
  const weatherFrom = new Date(from.getTime() - 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
  const weatherTo = new Date(to.getTime() + 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
  const nowIso = new Date().toISOString();
  const providerFilter = new Set(options.providers ?? []);
  const allowsProvider = (provider: string) =>
    providerFilter.size === 0 || providerFilter.has(provider);

  const [
    locationResult,
    preferencesResult,
    interestsResult,
    eventsResult,
    weatherResult,
    sportsResult,
    localEventsResult,
  ] = await Promise.all([
    database
      .from("context_locations")
      .select("*")
      .eq("brand_id", brandId)
      .maybeSingle(),
    database
      .from("brand_context_preferences")
      .select("category, enabled, priority")
      .eq("brand_id", brandId),
    database
      .from("brand_sports_interests")
      .select("*")
      .eq("brand_id", brandId)
      .eq("enabled", true),
    database
      .from("context_events")
      .select("*")
      .lte("starts_at", to.toISOString())
      .gte("expires_at", nowIso),
    database
      .from("context_weather")
      .select("*")
      .gte("forecast_date", weatherFrom)
      .lte("forecast_date", weatherTo)
      .gte("expires_at", nowIso),
    database
      .from("context_sports_events")
      .select("*")
      .gte("starts_at", from.toISOString())
      .lte("starts_at", to.toISOString())
      .gte("expires_at", nowIso),
    database
      .from("brand_local_events")
      .select("id,name,description,starts_at,ends_at,product_service_id,campaign_id")
      .eq("brand_id", brandId)
      .eq("active", true)
      .lte("starts_at", to.toISOString())
      .or(`ends_at.is.null,ends_at.gte.${from.toISOString()}`),
  ]);
  for (const result of [
    locationResult,
    preferencesResult,
    interestsResult,
    eventsResult,
    weatherResult,
    sportsResult,
    localEventsResult,
  ]) {
    if (result.error) throw result.error;
  }

  const location = locationResult.data;
  const preferences = enabledContextPriorities(asRows(preferencesResult.data));
  const interests = asRows(interestsResult.data);
  const hemisphere = location
    ? hemisphereForLatitude(Number(location.latitude))
    : null;
  const signals: ContextSignal[] = [];

  if (location && allowsProvider("OPEN_METEO") && preferences.has("WEATHER")) {
    for (const row of asRows(weatherResult.data)) {
      if (row.location_key !== location.location_key) continue;
      const startsAt = zonedDateTimeToUtc(
        `${row.forecast_date}T00:00`,
        row.timezone,
      ).toISOString();
      if (
        new Date(startsAt).getTime() + 24 * 60 * 60 * 1000 < from.getTime() ||
        new Date(startsAt).getTime() > to.getTime()
      )
        continue;
      const observedAt = row.observed_at;
      const expiresAt = row.expires_at;
      signals.push({
        id: `weather:${row.id}`,
        category: "WEATHER",
        type: "WEATHER",
        title: `${row.condition}, ${Math.round(Number(row.temperature_max_c))}°C`,
        startsAt,
        endsAt: null,
        timezone: location.timezone,
        facts: {
          ...row.facts,
          forecastDate: row.forecast_date,
          weatherCode: row.weather_code,
          condition: row.condition,
          temperatureMinC: Number(row.temperature_min_c),
          temperatureMaxC: Number(row.temperature_max_c),
          precipitationProbability: row.precipitation_probability,
        },
        source: row.provider,
        observedAt,
        expiresAt,
        relevancePriority: preferences.get("WEATHER")! * 10,
        matchReasons: [`Weather for ${location.display_name}`],
        freshness: freshnessFor({
          provider: row.provider,
          observedAt,
          expiresAt,
        }),
      });
    }
  }

  if (location) {
    for (const row of asRows(eventsResult.data)) {
      if (!allowsProvider(row.provider)) continue;
      const category = row.category as ContextCategory;
      const priority = preferences.get(category);
      if (!priority) continue;
      if (
        !calendarScopeMatches(
          {
            country_code: row.country_code,
            subdivision_codes: row.subdivision_codes ?? [],
            hemisphere: row.hemisphere,
          },
          location,
          hemisphere,
        )
      )
        continue;
      const eventStart = new Date(row.starts_at).getTime();
      const eventEnd = row.ends_at
        ? new Date(row.ends_at).getTime()
        : eventStart + 24 * 60 * 60 * 1000;
      if (eventEnd < from.getTime() || eventStart > to.getTime()) continue;

      const observedAt = row.observed_at;
      const expiresAt = row.expires_at;
      signals.push({
        id: `calendar:${row.id}`,
        category,
        type: calendarSignalType(row.event_type),
        title: row.name,
        startsAt: row.starts_at,
        endsAt: row.ends_at,
        timezone: location.timezone,
        facts: row.facts ?? {},
        source: row.provider,
        observedAt,
        expiresAt,
        relevancePriority: priority * 10,
        matchReasons: [
          row.country_code
            ? `Calendar for ${location.country_code}`
            : row.hemisphere
              ? `${row.hemisphere.toLowerCase()} hemisphere`
              : "Global calendar",
        ],
        freshness: freshnessFor({
          provider: row.provider,
          observedAt,
          expiresAt,
        }),
      });
    }
  }

  if (preferences.has("LOCAL_EVENTS")) {
    for (const event of asRows(localEventsResult.data)) {
      const startsAt = event.starts_at;
      const endsAt = event.ends_at;
      signals.push({
        id: `local:${event.id}`,
        category: "LOCAL_EVENTS",
        type: "LOCAL_EVENT",
        title: event.name,
        startsAt,
        endsAt,
        timezone: location?.timezone ?? "UTC",
        facts: {
          localEventId: event.id,
          description: event.description,
          productServiceId: event.product_service_id,
          campaignId: event.campaign_id,
        },
        source: "CUSTOMER_LOCAL_EVENT",
        observedAt: nowIso,
        expiresAt: endsAt ?? new Date(new Date(startsAt).getTime() + 24 * 60 * 60 * 1000).toISOString(),
        relevancePriority: preferences.get("LOCAL_EVENTS")! * 10,
        matchReasons: ["Your local event"],
        freshness: {
          provider: "CUSTOMER_LOCAL_EVENT",
          observedAt: nowIso,
          expiresAt: endsAt ?? new Date(new Date(startsAt).getTime() + 24 * 60 * 60 * 1000).toISOString(),
          stale: false,
        },
      });
    }
  }

  for (const row of asRows(sportsResult.data)) {
    if (!allowsProvider(row.provider)) continue;
    const category = row.sport as ContextCategory;
    const categoryPriority = preferences.get(category);
    if (!categoryPriority) continue;
    const matches = matchingSportsInterests(row, interests);
    if (!matches.length) continue;
    const interestPriority = Math.max(
      ...matches.map((interest) => interest.priority),
    );
    const observedAt = row.observed_at;
    const expiresAt = row.expires_at;
    signals.push({
      id: `sports:${row.id}`,
      category,
      type: "SPORTS",
      title: row.event_name,
      startsAt: row.starts_at,
      endsAt: null,
      timezone: location?.timezone ?? row.source_timezone,
      facts: {
        ...row.facts,
        sport: row.sport,
        competition: row.competition,
        participants: row.participants,
        status: row.status,
      },
      source: row.provider,
      observedAt,
      expiresAt,
      relevancePriority: categoryPriority * 10 + interestPriority,
      matchReasons: matches.map((interest) => `Matches ${interest.name}`),
      freshness: freshnessFor({
        provider: row.provider,
        observedAt,
        expiresAt,
      }),
    });
  }

  const ranked = rankAndDedupeSignals(signals, options.limit);
  const freshness = [
    ...new Map(
      ranked.map((signal) => [
        `${signal.source}:${signal.observedAt}:${signal.expiresAt}`,
        signal.freshness,
      ]),
    ).values(),
  ];
  return {
    brandId,
    window: { from: from.toISOString(), to: to.toISOString() },
    generatedAt: new Date().toISOString(),
    freshness,
    signals: ranked,
  };
}
