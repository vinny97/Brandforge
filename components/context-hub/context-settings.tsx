"use client";

import { useEffect, useState } from "react";
import { CloudSun, MapPin, Plus, Search, Trash2, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { BrandKnowledge } from "@/lib/brand-knowledge/types";
import {
  contextCategories,
  contextSports,
  type ContextLocation,
  type SportsSearchResult,
} from "@/lib/context-hub/types";

const labels: Record<string, string> = {
  WEATHER: "Weather",
  HOLIDAYS: "Public holidays & weekends",
  SEASONS: "Seasons",
  MARKETING_MOMENTS: "Marketing moments",
  LOCAL_EVENTS: "Your local events",
  FOOTBALL: "Football",
  BOXING: "Boxing",
  F1: "Formula 1",
};

function PrioritySelector({
  value,
  onChange,
  disabled,
}: {
  value: number;
  onChange: (value: number) => void;
  disabled?: boolean;
}) {
  return (
    <select
      aria-label="Priority"
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(Number(event.target.value))}
      className="h-10 rounded-xl border border-[#d9d7d0] bg-white px-3 text-sm"
    >
      {[5, 4, 3, 2, 1].map((priority) => (
        <option key={priority} value={priority}>
          Priority {priority}
        </option>
      ))}
    </select>
  );
}

export function ContextHubSettings({
  location,
  preferences,
  sportsInterests,
  canEdit,
  onLocationChange,
  onPreferencesChange,
  onSportsInterestsChange,
}: {
  location: BrandKnowledge["primaryLocation"];
  preferences: BrandKnowledge["contextPreferences"];
  sportsInterests: BrandKnowledge["sportsInterests"];
  canEdit: boolean;
  onLocationChange: (location: ContextLocation | null) => void;
  onPreferencesChange: (
    preferences: BrandKnowledge["contextPreferences"],
  ) => void;
  onSportsInterestsChange: (
    interests: BrandKnowledge["sportsInterests"],
  ) => void;
}) {
  const [locationQuery, setLocationQuery] = useState("");
  const [locationResults, setLocationResults] = useState<ContextLocation[]>([]);
  const [sport, setSport] =
    useState<(typeof contextSports)[number]>("FOOTBALL");
  const [sportsQuery, setSportsQuery] = useState("");
  const [sportsResults, setSportsResults] = useState<SportsSearchResult[]>([]);
  const [searching, setSearching] = useState<"location" | "sports" | null>(
    null,
  );
  const [lastRefresh, setLastRefresh] = useState<string | null>(null);
  const [providerUnavailable, setProviderUnavailable] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/context")
      .then(async (response) => {
        if (!response.ok) throw new Error("Context unavailable");
        return response.json() as Promise<{
          freshness?: Array<{ observedAt: string }>;
        }>;
      })
      .then((result) => {
        if (!active) return;
        const values = result.freshness?.map((item) => item.observedAt) ?? [];
        setLastRefresh(values.sort().at(-1) ?? null);
      })
      .catch(() => {
        if (active) setProviderUnavailable(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const searchLocation = async () => {
    if (locationQuery.trim().length < 2) return;
    setSearching("location");
    try {
      const response = await fetch(
        `/api/context/locations?q=${encodeURIComponent(locationQuery.trim())}`,
      );
      const result = (await response.json()) as { results?: ContextLocation[] };
      setLocationResults(response.ok ? (result.results ?? []) : []);
    } finally {
      setSearching(null);
    }
  };

  const searchSports = async () => {
    if (sportsQuery.trim().length < 2) return;
    setSearching("sports");
    try {
      const response = await fetch(
        `/api/context/sports?q=${encodeURIComponent(sportsQuery.trim())}&sport=${sport}`,
      );
      const result = (await response.json()) as {
        results?: SportsSearchResult[];
      };
      setSportsResults(response.ok ? (result.results ?? []) : []);
    } finally {
      setSearching(null);
    }
  };

  const controlled = new Set(contextCategories);
  const legacy = preferences.filter(
    (preference) => !controlled.has(preference.category.toUpperCase() as never),
  );

  return (
    <div className="grid gap-6">
      <div>
        <div className="flex items-center gap-2">
          <MapPin size={18} />
          <h3 className="font-semibold">Primary business location</h3>
        </div>
        <p className="mt-1 text-sm text-[#6c6962]">
          Weather, timezone, seasons and regional holidays use this location.
        </p>
        {location && (
          <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-[#d8e5db] bg-[#f1f8f2] p-4">
            <div>
              <p className="font-semibold">{location.displayName}</p>
              <p className="mt-1 text-xs text-[#5d715f]">
                {location.timezone} · {location.countryCode}
              </p>
            </div>
            <button
              type="button"
              disabled={!canEdit}
              aria-label="Remove primary location"
              onClick={() => onLocationChange(null)}
            >
              <Trash2 size={17} />
            </button>
          </div>
        )}
        <div className="mt-3 flex gap-2">
          <Input
            value={locationQuery}
            disabled={!canEdit}
            placeholder="Search city or postcode"
            onChange={(event) => setLocationQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                void searchLocation();
              }
            }}
          />
          <Button
            type="button"
            variant="outline"
            disabled={!canEdit || searching === "location"}
            onClick={() => void searchLocation()}
          >
            <Search size={16} /> Search
          </Button>
        </div>
        {locationResults.length > 0 && (
          <div className="mt-2 grid gap-2 rounded-2xl border border-[#e2dfd7] bg-white p-2">
            {locationResults.map((result) => (
              <button
                key={result.providerLocationId}
                type="button"
                className="rounded-xl px-3 py-2 text-left text-sm hover:bg-[#f5f3ed]"
                onClick={() => {
                  onLocationChange(result);
                  setLocationResults([]);
                  setLocationQuery("");
                }}
              >
                <strong>{result.displayName}</strong>
                <span className="ml-2 text-xs text-[#77736b]">
                  {result.timezone}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div>
        <div className="flex items-center gap-2">
          <CloudSun size={18} />
          <h3 className="font-semibold">Signal categories</h3>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {contextCategories.map((category) => {
            const preference = preferences.find(
              (item) => item.category.toUpperCase() === category,
            );
            return (
              <label
                key={category}
                className="flex items-center gap-3 rounded-2xl border border-[#e2dfd7] bg-white p-4"
              >
                <input
                  type="checkbox"
                  disabled={!canEdit}
                  checked={preference?.enabled ?? false}
                  onChange={(event) => {
                    const others = preferences.filter(
                      (item) => item.category.toUpperCase() !== category,
                    );
                    onPreferencesChange([
                      ...others,
                      {
                        category,
                        enabled: event.target.checked,
                        priority: preference?.priority ?? 3,
                      },
                    ]);
                  }}
                />
                <span className="min-w-0 flex-1 text-sm font-semibold">
                  {labels[category]}
                </span>
                <PrioritySelector
                  value={preference?.priority ?? 3}
                  disabled={!canEdit || !preference?.enabled}
                  onChange={(priority) => {
                    const others = preferences.filter(
                      (item) => item.category.toUpperCase() !== category,
                    );
                    onPreferencesChange([
                      ...others,
                      { category, enabled: true, priority },
                    ]);
                  }}
                />
              </label>
            );
          })}
        </div>
        {legacy.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#fff6df] p-4 text-sm text-[#72520a]">
            <span>
              Legacy categories are preserved but do not match live signals:{" "}
              {legacy.map((item) => item.category).join(", ")}.
            </span>
            {canEdit && (
              <button
                type="button"
                className="font-semibold underline underline-offset-4"
                onClick={() =>
                  onPreferencesChange(
                    preferences.filter(
                      (preference) =>
                        !legacy.some(
                          (item) => item.category === preference.category,
                        ),
                    ),
                  )
                }
              >
                Remove legacy categories
              </button>
            )}
          </div>
        )}
      </div>

      <div>
        <div className="flex items-center gap-2">
          <Trophy size={18} />
          <h3 className="font-semibold">Named sports interests</h3>
        </div>
        <p className="mt-1 text-sm text-[#6c6962]">
          Only events matching a selected team, league, fighter, promotion or
          series can appear.
        </p>
        <div className="mt-3 grid gap-2 sm:grid-cols-[140px_1fr_auto]">
          <select
            value={sport}
            disabled={!canEdit}
            onChange={(event) =>
              setSport(event.target.value as (typeof contextSports)[number])
            }
            className="h-12 rounded-xl border border-[#d9d7d0] bg-white px-3"
          >
            {contextSports.map((value) => (
              <option key={value} value={value}>
                {labels[value]}
              </option>
            ))}
          </select>
          <Input
            value={sportsQuery}
            disabled={!canEdit}
            placeholder="Search team, league, fighter or series"
            onChange={(event) => setSportsQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                void searchSports();
              }
            }}
          />
          <Button
            type="button"
            variant="outline"
            disabled={!canEdit || searching === "sports"}
            onClick={() => void searchSports()}
          >
            <Search size={16} /> Search
          </Button>
        </div>
        {sportsResults.length > 0 && (
          <div className="mt-2 grid gap-2 rounded-2xl border border-[#e2dfd7] bg-white p-2">
            {sportsResults.map((result) => (
              <button
                key={`${result.entityType}:${result.providerEntityId}`}
                type="button"
                className="flex items-center justify-between rounded-xl px-3 py-2 text-left text-sm hover:bg-[#f5f3ed]"
                onClick={() => {
                  if (
                    !sportsInterests.some(
                      (interest) =>
                        interest.providerEntityId === result.providerEntityId,
                    )
                  )
                    onSportsInterestsChange([
                      ...sportsInterests,
                      { ...result, enabled: true, priority: 3 },
                    ]);
                  setSportsResults([]);
                }}
              >
                <span>
                  <strong>{result.name}</strong>
                  <span className="ml-2 text-xs text-[#77736b]">
                    {result.entityType.toLowerCase()}
                  </span>
                </span>
                <Plus size={16} />
              </button>
            ))}
          </div>
        )}
        <div className="mt-3 grid gap-2">
          {sportsInterests.map((interest, index) => (
            <div
              key={`${interest.providerEntityId}:${index}`}
              className="flex items-center gap-3 rounded-2xl border border-[#e2dfd7] bg-white p-4"
            >
              <input
                type="checkbox"
                disabled={!canEdit}
                checked={interest.enabled}
                onChange={(event) =>
                  onSportsInterestsChange(
                    sportsInterests.map((item, itemIndex) =>
                      itemIndex === index
                        ? { ...item, enabled: event.target.checked }
                        : item,
                    ),
                  )
                }
              />
              <span className="min-w-0 flex-1 text-sm">
                <strong>{interest.name}</strong>
                <span className="ml-2 text-xs text-[#77736b]">
                  {labels[interest.sport]}
                </span>
              </span>
              <PrioritySelector
                value={interest.priority}
                disabled={!canEdit}
                onChange={(priority) =>
                  onSportsInterestsChange(
                    sportsInterests.map((item, itemIndex) =>
                      itemIndex === index ? { ...item, priority } : item,
                    ),
                  )
                }
              />
              <button
                type="button"
                disabled={!canEdit}
                aria-label={`Remove ${interest.name}`}
                onClick={() =>
                  onSportsInterestsChange(
                    sportsInterests.filter(
                      (_, itemIndex) => itemIndex !== index,
                    ),
                  )
                }
              >
                <Trash2 size={17} />
              </button>
            </div>
          ))}
        </div>
      </div>

      <p className="text-xs text-[#77736b]">
        {providerUnavailable
          ? "Signal providers are temporarily unavailable."
          : lastRefresh
            ? `Latest cached signal: ${new Date(lastRefresh).toLocaleString()}`
            : "No provider data has been refreshed yet. Refreshes run hourly."}
      </p>
    </div>
  );
}
