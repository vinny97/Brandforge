import type { SupabaseClient } from "@supabase/supabase-js";
import { buildCalendarMaterial } from "../calendar-data";
import { readContextResult } from "../context-reader";
import {
  claimSync,
  fetchJson,
  finishSync,
  isFresh,
  latestSuccessfulSync,
} from "../provider-utils";
import type { ContextProvider } from "../types";

type NagerHoliday = {
  date: string;
  name: string;
  countryCode: string;
  subdivisionCodes: string[] | null;
  nationalHoliday: boolean;
  holidayTypes: string[];
};

const DAY = 24 * 60 * 60 * 1000;

export class CalendarProvider implements ContextProvider {
  readonly id = "CALENDAR";
  readonly name = "Calendar and seasons";

  constructor(private readonly database: SupabaseClient) {}

  async getContext(brandId: string) {
    return readContextResult(this.database, brandId, {
      providers: ["NAGER_DATE", "BRANDFORGE_CALENDAR"],
    });
  }

  async refresh() {
    const { data: locations, error } = await this.database
      .from("context_locations")
      .select("country_code");
    if (error) throw error;
    const countries = [
      ...new Set((locations ?? []).map((row) => row.country_code)),
    ];
    const now = new Date();
    const years = [now.getUTCFullYear(), now.getUTCFullYear() + 1];

    await this.refreshMaterial(now, years);
    for (const country of countries) {
      for (const year of years) await this.refreshCountry(country, year);
    }
  }

  private async refreshMaterial(now: Date, years: number[]) {
    const provider = "BRANDFORGE_CALENDAR";
    const scope = "global";
    const lastRun = await latestSuccessfulSync(this.database, provider, scope);
    if (isFresh(lastRun, DAY)) return;
    const logId = await claimSync(this.database, provider, scope);
    if (!logId) return;
    try {
      const material = buildCalendarMaterial(now, years);
      const observedAt = new Date().toISOString();
      const expiresAt = new Date(Date.now() + 7 * DAY).toISOString();
      const { error } = await this.database.from("context_events").upsert(
        material.map((event) => ({
          provider,
          external_id: event.externalId,
          event_type: event.eventType,
          category: event.category,
          name: event.name,
          starts_at: event.startsAt,
          ends_at: event.endsAt,
          country_code: null,
          subdivision_codes: [],
          hemisphere: event.hemisphere,
          facts: event.facts,
          observed_at: observedAt,
          expires_at: expiresAt,
        })),
        { onConflict: "provider,external_id" },
      );
      if (error) throw error;
      await finishSync(this.database, logId, {
        status: "SUCCEEDED",
        recordsProcessed: material.length,
      });
    } catch (error) {
      await finishSync(this.database, logId, { status: "FAILED", error });
    }
  }

  private async refreshCountry(countryCode: string, year: number) {
    const provider = "NAGER_DATE";
    const scope = `${countryCode}:${year}`;
    const lastRun = await latestSuccessfulSync(this.database, provider, scope);
    if (isFresh(lastRun, DAY)) return;
    const logId = await claimSync(this.database, provider, scope);
    if (!logId) return;
    try {
      const holidays = await fetchJson<NagerHoliday[]>(
        `https://date.nager.at/api/v4/Holidays/${encodeURIComponent(countryCode)}/${year}`,
      );
      if (!Array.isArray(holidays))
        throw new Error("Holiday provider returned an invalid response.");
      const observedAt = new Date().toISOString();
      const expiresAt = new Date(Date.now() + 7 * DAY).toISOString();
      const { error } = await this.database.from("context_events").upsert(
        holidays.map((holiday) => ({
          provider,
          external_id: `${holiday.countryCode}:${holiday.date}:${holiday.name}`,
          event_type: "HOLIDAY",
          category: "HOLIDAYS",
          name: holiday.name,
          starts_at: `${holiday.date}T00:00:00.000Z`,
          ends_at: null,
          country_code: holiday.countryCode.toUpperCase(),
          subdivision_codes: holiday.subdivisionCodes ?? [],
          hemisphere: null,
          facts: {
            date: holiday.date,
            allDay: true,
            nationalHoliday: holiday.nationalHoliday,
            holidayTypes: holiday.holidayTypes,
          },
          observed_at: observedAt,
          expires_at: expiresAt,
        })),
        { onConflict: "provider,external_id" },
      );
      if (error) throw error;
      await finishSync(this.database, logId, {
        status: "SUCCEEDED",
        recordsProcessed: holidays.length,
      });
    } catch (error) {
      await finishSync(this.database, logId, { status: "FAILED", error });
    }
  }
}
