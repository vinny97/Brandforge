import { describe, expect, it } from "vitest";
import {
  buildAdaptiveIdeasContext,
  buildSeasonalAndWeatherTriggers,
  summarizeIdeaHistory,
} from "@/lib/ideas/adaptive-context";
import { dissectBusiness } from "@/lib/ideas/business-dissection";
import type { ContextSignal } from "@/lib/context-hub/types";

function makeSignal(overrides: Partial<ContextSignal>): ContextSignal {
  return {
    id: "sig-1",
    category: "WEATHER",
    type: "WEATHER",
    title: "Forecast",
    startsAt: "2026-07-15T12:00:00.000Z",
    endsAt: null,
    timezone: "Europe/London",
    facts: {},
    source: "OPEN_METEO",
    observedAt: "2026-12-16T12:00:00.000Z",
    expiresAt: "2026-12-17T12:00:00.000Z",
    relevancePriority: 4,
    matchReasons: [],
    freshness: {
      provider: "OPEN_METEO",
      observedAt: "2026-12-16T12:00:00.000Z",
      expiresAt: "2026-12-17T12:00:00.000Z",
      stale: false,
    },
    ...overrides,
  };
}

describe("dissectBusiness", () => {
  it("identifies a UK sports bar and recommends Premier League & Champions League", () => {
    const result = dissectBusiness({
      brand: {
        name: "The Crossbar",
        industry: "Sports Bar",
        shortDescription:
          "Live Sky Sports and TNT Sports on 4K big screens in Manchester.",
        websiteUrl: "https://thecrossbar.co.uk",
        countryCode: "GB",
      },
      products: [
        { name: "Matchday Pint & Wings", category: "Food & Drink" },
        { name: "Draft Lager", category: "Drinks" },
      ],
    });

    expect(result.venueArchetype).toBe("sports_bar");
    expect(result.isSportsVenue).toBe(true);
    expect(result.countryCode).toBe("GB");
    expect(result.recommendedSportsLeagues.map((l) => l.name)).toContain(
      "English Premier League",
    );
  });

  it("identifies a US sports bar and recommends NBA, MLB, and NFL", () => {
    const result = dissectBusiness({
      brand: {
        name: "Liberty Tap & Grill",
        industry: "Sports Bar",
        shortDescription:
          "Watch the game on 20 HD screens with craft beer in Chicago.",
        countryCode: "US",
      },
      products: [{ name: "Craft Beer Pitchers" }],
    });

    expect(result.venueArchetype).toBe("sports_bar");
    expect(result.countryCode).toBe("US");
    const leagues = result.recommendedSportsLeagues.map((l) => l.name);
    expect(leagues).toContain("NBA");
    expect(leagues).toContain("MLB");
    expect(leagues).toContain("NFL");
  });

  it("distinguishes a brunch cafe from a coffee-only cafe and tracks verified iced drinks", () => {
    const coffeeOnly = dissectBusiness({
      brand: {
        name: "Origin Espresso Bar",
        industry: "Coffee Shop",
        shortDescription: "Specialty coffee and espresso bar in London.",
      },
      products: [
        { name: "Iced Oat Latte" },
        { name: "Flat White" },
        { name: "Cold Brew" },
      ],
    });

    expect(coffeeOnly.venueArchetype).toBe("specialty_coffee_only");
    expect(coffeeOnly.menuCapabilities.sellsBrunch).toBe(false);
    expect(coffeeOnly.menuCapabilities.sellsIcedDrinks).toBe(true);
    expect(coffeeOnly.menuCapabilities.icedDrinkItems).toEqual([
      "Iced Oat Latte",
      "Cold Brew",
    ]);

    const brunchCafe = dissectBusiness({
      brand: {
        name: "Sunny Side Cafe",
        industry: "Cafe",
        shortDescription: "All-day brunch, eggs benedict, and specialty coffee.",
      },
      products: [{ name: "Avocado Toast" }, { name: "Cappuccino" }],
    });

    expect(brunchCafe.venueArchetype).toBe("brunch_cafe");
    expect(brunchCafe.menuCapabilities.sellsBrunch).toBe(true);
  });
});

describe("buildSeasonalAndWeatherTriggers & learning", () => {
  it("recommends verified iced drinks on hot days and festive drinks in cold December", () => {
    const cafe = dissectBusiness({
      brand: {
        name: "Origin Espresso Bar",
        industry: "Cafe",
        shortDescription: "Specialty coffee shop.",
        countryCode: "GB",
      },
      products: [
        { name: "Iced Oat Latte" },
        { name: "Gingerbread Latte" },
      ],
    });

    const hotTriggers = buildSeasonalAndWeatherTriggers({
      dissection: cafe,
      signals: [
        makeSignal({
          type: "WEATHER",
          category: "WEATHER",
          startsAt: "2026-07-18T12:00:00.000Z",
          facts: { tempMax: 27, condition: "Clear" },
        }),
      ],
      now: new Date("2026-07-17T10:00:00.000Z"),
    });
    expect(hotTriggers.weatherTriggers[0]).toContain("Iced Oat Latte");

    const winterTriggers = buildSeasonalAndWeatherTriggers({
      dissection: cafe,
      signals: [
        makeSignal({
          type: "WEATHER",
          category: "WEATHER",
          startsAt: "2026-12-16T12:00:00.000Z",
          facts: { tempMax: 4, tempMin: 0, condition: "Overcast" },
        }),
      ],
      now: new Date("2026-12-16T10:00:00.000Z"),
    });
    expect(winterTriggers.weatherTriggers[0]).toContain("Gingerbread Latte");
    expect(winterTriggers.seasonalTriggers[0]).toContain("December festive");
  });

  it("learns preferred and dismissed recipes from idea history", () => {
    const summary = summarizeIdeaHistory([
      {
        status: "USED",
        recipe_key: "matchday_fixture",
        suggested_format: "IMAGE_POST",
        source_reason: "Arsenal vs Chelsea",
      },
      {
        status: "USED",
        recipe_key: "matchday_fixture",
        suggested_format: "IMAGE_POST",
        source_reason: "Liverpool vs Man City",
      },
      {
        status: "DISMISSED",
        recipe_key: "generic_quote",
        suggested_format: "CAROUSEL",
        source_reason: "Evergreen",
      },
      {
        status: "DISMISSED",
        recipe_key: "generic_quote",
        suggested_format: "CAROUSEL",
        source_reason: "Evergreen",
      },
    ]);

    expect(summary.preferredRecipes).toEqual(["matchday_fixture"]);
    expect(summary.avoidRecipes).toEqual(["generic_quote"]);
    expect(summary.preferredFormats).toEqual(["IMAGE_POST"]);
  });

  it("blocks sports ideas for non-sports cocktail bars in grounding rules", () => {
    const cocktailBar = dissectBusiness({
      brand: {
        name: "Velvet & Rye",
        industry: "Cocktail Bar",
        shortDescription: "Intimate craft cocktail bar and speakeasy.",
        countryCode: "GB",
      },
      products: [{ name: "Smoked Old Fashioned" }],
    });

    const adaptive = buildAdaptiveIdeasContext({
      dissection: cocktailBar,
      signals: [],
      now: new Date("2026-12-16T10:00:00.000Z"),
    });

    expect(adaptive.venueArchetype).toBe("cocktail_bar");
    expect(
      adaptive.groundingRules.some((r) =>
        r.includes("not classified as a sports bar"),
      ),
    ).toBe(true);
  });
});
