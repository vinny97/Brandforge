import "server-only";

import { z } from "zod";
import { fetchJson } from "./provider-utils";
import type { ContextLocation } from "./types";

const geocodingResponseSchema = z.object({
  results: z
    .array(
      z.object({
        id: z.number(),
        name: z.string(),
        latitude: z.number(),
        longitude: z.number(),
        timezone: z.string(),
        country_code: z.string().length(2),
        country: z.string().optional(),
        admin1: z.string().optional(),
      }),
    )
    .optional(),
});

export async function searchLocations(
  query: string,
): Promise<ContextLocation[]> {
  const url = new URL(
    "/v1/search",
    process.env.OPEN_METEO_GEOCODING_BASE_URL ??
      "https://geocoding-api.open-meteo.com",
  );
  url.searchParams.set("name", query);
  url.searchParams.set("count", "8");
  url.searchParams.set("language", "en");
  url.searchParams.set("format", "json");
  if (process.env.OPEN_METEO_API_KEY)
    url.searchParams.set("apikey", process.env.OPEN_METEO_API_KEY);
  const parsed = geocodingResponseSchema.parse(await fetchJson<unknown>(url));
  return (parsed.results ?? []).map((result) => {
    const countryCode = result.country_code.toUpperCase();
    const displayName = [result.name, result.admin1, result.country]
      .filter(Boolean)
      .join(", ");
    return {
      provider: "OPEN_METEO",
      providerLocationId: String(result.id),
      locationKey: `${result.latitude.toFixed(4)},${result.longitude.toFixed(4)}`,
      displayName,
      latitude: result.latitude,
      longitude: result.longitude,
      countryCode,
      // Open-Meteo returns an administrative name, not an ISO subdivision code.
      subdivisionCode: null,
      timezone: result.timezone,
    };
  });
}
