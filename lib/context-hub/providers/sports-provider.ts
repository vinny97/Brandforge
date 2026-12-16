import type { SupabaseClient } from "@supabase/supabase-js";
import { readContextResult } from "../context-reader";
import {
  claimSync,
  fetchJson,
  finishSync,
  isFresh,
  latestSuccessfulSync,
} from "../provider-utils";
import type {
  ContextProvider,
  ContextSport,
  SportsEntityType,
  SportsSearchResult,
} from "../types";

type SportsDbEvent = {
  idEvent: string;
  idLeague?: string;
  idHomeTeam?: string;
  idAwayTeam?: string;
  strEvent: string;
  strLeague?: string;
  strSport?: string;
  strHomeTeam?: string;
  strAwayTeam?: string;
  strTimestamp?: string;
  dateEvent?: string;
  strTime?: string;
  strStatus?: string;
  strCountry?: string;
};

type SportsDbTeam = {
  idTeam: string;
  strTeam: string;
  strSport: string;
};

type SportsDbLeague = {
  idLeague: string;
  strLeague: string;
  strSport: string;
};

const HOUR = 60 * 60 * 1000;
const sportNames: Record<ContextSport, string[]> = {
  FOOTBALL: ["Soccer", "Football"],
  BASKETBALL: ["Basketball"],
  BASEBALL: ["Baseball"],
  AMERICAN_FOOTBALL: ["American Football"],
  BOXING: ["Fighting", "Boxing"],
  F1: ["Motorsport"],
};

function mapSport(value: string | undefined): ContextSport | null {
  const normalized = value?.toLowerCase() ?? "";
  if (normalized.includes("american football")) return "AMERICAN_FOOTBALL";
  if (normalized.includes("basketball")) return "BASKETBALL";
  if (normalized.includes("baseball")) return "BASEBALL";
  if (normalized.includes("soccer") || normalized === "football")
    return "FOOTBALL";
  if (normalized.includes("fight") || normalized.includes("box"))
    return "BOXING";
  if (normalized.includes("motor")) return "F1";
  return null;
}

function eventStart(event: SportsDbEvent) {
  const timestamp = event.strTimestamp?.trim();
  if (timestamp) {
    const parsed = new Date(timestamp);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  const date = event.dateEvent;
  if (!date) return null;
  const time = event.strTime?.match(/^\d{2}:\d{2}(?::\d{2})?/)
    ? event.strTime
    : "00:00:00";
  const parsed = new Date(`${date}T${time}Z`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export class SportsProvider implements ContextProvider {
  readonly id = "THESPORTSDB";
  readonly name = "TheSportsDB";

  constructor(
    private readonly database: SupabaseClient,
    private readonly apiKey = process.env.THESPORTSDB_API_KEY ?? "123",
    private readonly baseUrl = process.env.THESPORTSDB_BASE_URL ??
      "https://www.thesportsdb.com/api/v1/json",
  ) {}

  async getContext(brandId: string) {
    return readContextResult(this.database, brandId, {
      providers: [this.id],
    });
  }

  async refresh() {
    const { data: interests, error } = await this.database
      .from("brand_sports_interests")
      .select("*")
      .eq("enabled", true)
      .eq("provider", this.id);
    if (error) throw error;
    const unique = [
      ...new Map(
        (interests ?? []).map((interest) => [
          `${interest.entity_type}:${interest.provider_entity_id}`,
          interest,
        ]),
      ).values(),
    ];
    for (const interest of unique) await this.refreshInterest(interest);
  }

  async search(
    query: string,
    sport: ContextSport,
  ): Promise<SportsSearchResult[]> {
    const encodedQuery = encodeURIComponent(query);
    const [teamsResponse, leaguesResponse] = await Promise.all([
      fetchJson<{ teams: SportsDbTeam[] | null }>(
        `${this.baseUrl}/${this.apiKey}/searchteams.php?t=${encodedQuery}`,
      ).catch(() => ({ teams: null })),
      fetchJson<{ leagues: SportsDbLeague[] | null }>(
        `${this.baseUrl}/${this.apiKey}/all_leagues.php`,
      ).catch(() => ({ leagues: null })),
    ]);
    const allowedNames = sportNames[sport];
    const teams = (teamsResponse.teams ?? [])
      .filter((team) => allowedNames.includes(team.strSport))
      .map((team) => ({
        sport,
        entityType: (sport === "BOXING"
          ? "FIGHTER"
          : "TEAM") as SportsEntityType,
        provider: this.id as "THESPORTSDB",
        providerEntityId: team.idTeam,
        name: team.strTeam,
      }));
    const lowerQuery = query.toLowerCase();
    const leagues = (leaguesResponse.leagues ?? [])
      .filter(
        (league) =>
          allowedNames.includes(league.strSport) &&
          league.strLeague.toLowerCase().includes(lowerQuery),
      )
      .slice(0, 10)
      .map((league) => ({
        sport,
        entityType: (sport === "F1"
          ? "SERIES"
          : sport === "BOXING"
            ? "PROMOTION"
            : "LEAGUE") as SportsEntityType,
        provider: this.id as "THESPORTSDB",
        providerEntityId: league.idLeague,
        name: league.strLeague,
      }));
    return [...teams, ...leagues].slice(0, 12);
  }

  private async refreshInterest(interest: Record<string, unknown>) {
    const scope = `${interest.entity_type}:${interest.provider_entity_id}`;
    const lastRun = await latestSuccessfulSync(this.database, this.id, scope);
    if (isFresh(lastRun, HOUR)) return;
    const logId = await claimSync(this.database, this.id, scope);
    if (!logId) return;
    try {
      const leagueLike = ["LEAGUE", "PROMOTION", "SERIES"].includes(
        String(interest.entity_type),
      );
      const endpoint = leagueLike ? "eventsnextleague.php" : "eventsnext.php";
      const response = await fetchJson<{ events: SportsDbEvent[] | null }>(
        `${this.baseUrl}/${this.apiKey}/${endpoint}?id=${encodeURIComponent(String(interest.provider_entity_id))}`,
      );
      const now = Date.now();
      const maximum = now + 14 * 24 * HOUR;
      const events = (response.events ?? [])
        .map((event) => ({ event, startsAt: eventStart(event) }))
        .filter((item): item is { event: SportsDbEvent; startsAt: Date } =>
          Boolean(
            item.startsAt &&
            item.startsAt.getTime() >= now &&
            item.startsAt.getTime() <= maximum,
          ),
        );
      const observedAt = new Date().toISOString();
      const expiresAt = new Date(Date.now() + 6 * HOUR).toISOString();
      const rows = events.flatMap(({ event, startsAt }) => {
        const sport = mapSport(event.strSport) ?? interest.sport;
        if (!sport) return [];
        return [
          {
            provider: this.id,
            external_id: event.idEvent,
            sport,
            competition: event.strLeague ?? null,
            event_name: event.strEvent,
            participants: [event.strHomeTeam, event.strAwayTeam].filter(
              Boolean,
            ),
            provider_entity_ids: [
              interest.provider_entity_id,
              event.idLeague,
              event.idHomeTeam,
              event.idAwayTeam,
            ]
              .filter(Boolean)
              .map(String),
            starts_at: startsAt.toISOString(),
            source_timezone: "UTC",
            status: event.strStatus || "SCHEDULED",
            country_code: null,
            facts: { sourceCountry: event.strCountry ?? null },
            observed_at: observedAt,
            expires_at: expiresAt,
          },
        ];
      });
      if (rows.length) {
        const { error } = await this.database
          .from("context_sports_events")
          .upsert(rows, { onConflict: "provider,external_id" });
        if (error) throw error;
      }
      await finishSync(this.database, logId, {
        status: "SUCCEEDED",
        recordsProcessed: rows.length,
      });
    } catch (error) {
      await finishSync(this.database, logId, { status: "FAILED", error });
    }
  }
}
