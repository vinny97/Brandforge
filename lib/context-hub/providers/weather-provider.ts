import type { SupabaseClient } from "@supabase/supabase-js";
import { readContextResult } from "../context-reader";
import {
  claimSync,
  fetchJson,
  finishSync,
  isFresh,
  latestSuccessfulSync,
} from "../provider-utils";
import type { ContextProvider } from "../types";

type OpenMeteoForecast = {
  timezone: string;
  daily: {
    time: string[];
    weather_code: number[];
    temperature_2m_max: number[];
    temperature_2m_min: number[];
    precipitation_probability_max: Array<number | null>;
  };
};

const HOUR = 60 * 60 * 1000;

export function weatherCodeLabel(code: number) {
  if (code === 0) return "Clear";
  if ([1, 2].includes(code)) return "Mostly clear";
  if (code === 3) return "Overcast";
  if ([45, 48].includes(code)) return "Fog";
  if (code >= 51 && code <= 57) return "Drizzle";
  if (code >= 61 && code <= 67) return "Rain";
  if (code >= 71 && code <= 77) return "Snow";
  if (code >= 80 && code <= 82) return "Rain showers";
  if (code >= 85 && code <= 86) return "Snow showers";
  if (code >= 95) return "Thunderstorms";
  return "Mixed conditions";
}

export class WeatherProvider implements ContextProvider {
  readonly id = "OPEN_METEO";
  readonly name = "Open-Meteo weather";

  constructor(
    private readonly database: SupabaseClient,
    private readonly apiKey = process.env.OPEN_METEO_API_KEY,
    private readonly baseUrl = process.env.OPEN_METEO_BASE_URL ??
      "https://api.open-meteo.com",
  ) {}

  async getContext(brandId: string) {
    return readContextResult(this.database, brandId, {
      providers: [this.id],
    });
  }

  async refresh() {
    const { data: locations, error } = await this.database
      .from("context_locations")
      .select("*")
      .order("location_key");
    if (error) throw error;
    const uniqueLocations = [
      ...new Map(
        (locations ?? []).map((location) => [location.location_key, location]),
      ).values(),
    ];
    const pending: Array<{
      location: Record<string, unknown>;
      scope: string;
      logId: string;
    }> = [];
    for (const location of uniqueLocations) {
      const scope = String(location.location_key);
      const lastRun = await latestSuccessfulSync(this.database, this.id, scope);
      if (isFresh(lastRun, 6 * HOUR)) continue;
      const logId = await claimSync(this.database, this.id, scope);
      if (logId) pending.push({ location, scope, logId });
    }
    for (let index = 0; index < pending.length; index += 50)
      await this.refreshBatch(pending.slice(index, index + 50));
  }

  private async refreshBatch(
    batch: Array<{
      location: Record<string, unknown>;
      scope: string;
      logId: string;
    }>,
  ) {
    if (!batch.length) return;
    try {
      const url = new URL("/v1/forecast", this.baseUrl);
      url.searchParams.set(
        "latitude",
        batch.map(({ location }) => String(location.latitude)).join(","),
      );
      url.searchParams.set(
        "longitude",
        batch.map(({ location }) => String(location.longitude)).join(","),
      );
      url.searchParams.set(
        "daily",
        "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
      );
      url.searchParams.set("timezone", "auto");
      url.searchParams.set("forecast_days", "7");
      if (this.apiKey) url.searchParams.set("apikey", this.apiKey);
      const response = await fetchJson<OpenMeteoForecast | OpenMeteoForecast[]>(
        url,
      );
      const forecasts = Array.isArray(response) ? response : [response];
      if (forecasts.length !== batch.length)
        throw new Error("Weather provider returned an invalid response.");

      const observedAt = new Date().toISOString();
      const expiresAt = new Date(Date.now() + 12 * HOUR).toISOString();
      for (const [index, item] of batch.entries()) {
        const forecast = forecasts[index];
        if (
          !forecast?.daily ||
          !Array.isArray(forecast.daily.time) ||
          !forecast.daily.time.length
        ) {
          await finishSync(this.database, item.logId, {
            status: "FAILED",
            error: new Error("Weather provider returned an invalid response."),
          });
          continue;
        }
        const rows = forecast.daily.time.map((date, dayIndex) => ({
          provider: this.id,
          location_key: item.scope,
          forecast_date: date,
          timezone: forecast.timezone || item.location.timezone,
          weather_code: forecast.daily.weather_code[dayIndex],
          condition: weatherCodeLabel(forecast.daily.weather_code[dayIndex]),
          temperature_min_c: forecast.daily.temperature_2m_min[dayIndex],
          temperature_max_c: forecast.daily.temperature_2m_max[dayIndex],
          precipitation_probability:
            forecast.daily.precipitation_probability_max[dayIndex] ?? 0,
          facts: {},
          observed_at: observedAt,
          expires_at: expiresAt,
        }));
        const { error } = await this.database
          .from("context_weather")
          .upsert(rows, {
            onConflict: "provider,location_key,forecast_date",
          });
        if (error) {
          await finishSync(this.database, item.logId, {
            status: "FAILED",
            error,
          });
        } else {
          await finishSync(this.database, item.logId, {
            status: "SUCCEEDED",
            recordsProcessed: rows.length,
          });
        }
      }
    } catch (error) {
      await Promise.all(
        batch.map(({ logId }) =>
          finishSync(this.database, logId, { status: "FAILED", error }),
        ),
      );
    }
  }
}
