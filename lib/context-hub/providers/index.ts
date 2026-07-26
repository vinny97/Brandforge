import type { SupabaseClient } from "@supabase/supabase-js";
import { CalendarProvider } from "./calendar-provider";
import { SportsProvider } from "./sports-provider";
import { WeatherProvider } from "./weather-provider";

export function createContextProviders(database: SupabaseClient) {
  return [
    new CalendarProvider(database),
    new WeatherProvider(database),
    new SportsProvider(database),
  ];
}
