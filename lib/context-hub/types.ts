export const contextCategories = [
  "WEATHER",
  "HOLIDAYS",
  "SEASONS",
  "MARKETING_MOMENTS",
  "LOCAL_EVENTS",
  "FOOTBALL",
  "BASKETBALL",
  "BASEBALL",
  "AMERICAN_FOOTBALL",
  "BOXING",
  "F1",
] as const;
export type ContextCategory = (typeof contextCategories)[number];

export const contextSports = [
  "FOOTBALL",
  "BASKETBALL",
  "BASEBALL",
  "AMERICAN_FOOTBALL",
  "BOXING",
  "F1",
] as const;
export type ContextSport = (typeof contextSports)[number];

export const sportsEntityTypes = [
  "TEAM",
  "LEAGUE",
  "FIGHTER",
  "PROMOTION",
  "SERIES",
] as const;
export type SportsEntityType = (typeof sportsEntityTypes)[number];

export type ContextLocation = {
  id?: string;
  provider: "OPEN_METEO";
  providerLocationId: string;
  locationKey: string;
  displayName: string;
  latitude: number;
  longitude: number;
  countryCode: string;
  subdivisionCode: string | null;
  timezone: string;
};

export type SportsInterest = {
  id?: string;
  sport: ContextSport;
  entityType: SportsEntityType;
  provider: "THESPORTSDB";
  providerEntityId: string;
  name: string;
  enabled: boolean;
  priority: number;
};

export type ContextFreshness = {
  provider: string;
  observedAt: string;
  expiresAt: string;
  stale: boolean;
};

export type ContextSignal = {
  id: string;
  category: ContextCategory;
  type:
    | "WEATHER"
    | "HOLIDAY"
    | "WEEKEND"
    | "SEASON"
    | "MARKETING_MOMENT"
    | "LOCAL_EVENT"
    | "SPORTS";
  title: string;
  startsAt: string;
  endsAt: string | null;
  timezone: string;
  facts: Record<string, unknown>;
  source: string;
  observedAt: string;
  expiresAt: string;
  relevancePriority: number;
  matchReasons: string[];
  freshness: ContextFreshness;
};

export type ContextResult = {
  brandId: string;
  window: { from: string; to: string };
  generatedAt: string;
  freshness: ContextFreshness[];
  signals: ContextSignal[];
};

export interface ContextProvider {
  id: string;
  name: string;
  refresh(): Promise<void>;
  getContext(brandId: string): Promise<ContextResult>;
}

export type SportsSearchResult = Omit<
  SportsInterest,
  "id" | "enabled" | "priority"
>;
