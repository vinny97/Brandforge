import type { OutcomeLearningSummary } from "@/lib/content-intelligence/outcome-feedback";
import type { ContextSignal } from "@/lib/context-hub/types";
import type { BusinessDissection } from "./business-dissection";

export type IdeaHistoryRow = {
  status: string;
  recipe_key: string | null;
  suggested_format: string | null;
  source_reason: string | null;
};

export type IdeaLearningSummary = {
  acceptedCount: number;
  dismissedCount: number;
  preferredRecipes: string[];
  avoidRecipes: string[];
  preferredFormats: string[];
  guidance: string[];
};

export type AdaptiveIdeasContext = {
  venueArchetype: BusinessDissection["venueArchetype"];
  countryCode: string | null;
  verifiedMenuItems: string[];
  weatherTriggers: string[];
  seasonalTriggers: string[];
  sportsTriggers: string[];
  opportunityTriggers: string[];
  learningGuidance: string[];
  preferredFormats: string[];
  preferredRecipes: string[];
  avoidRecipes: string[];
  groundingRules: string[];
  learningStats: {
    acceptedCount: number;
    dismissedCount: number;
  };
};

export function summarizeIdeaHistory(
  rows: IdeaHistoryRow[],
): IdeaLearningSummary {
  const recipeStats = new Map<string, { accepted: number; dismissed: number }>();
  const formatStats = new Map<string, { accepted: number; dismissed: number }>();
  let acceptedCount = 0;
  let dismissedCount = 0;

  for (const row of rows) {
    const isAccepted = row.status === "USED" || row.status === "SELECTED";
    const isDismissed = row.status === "DISMISSED";
    if (!isAccepted && !isDismissed) continue;

    if (isAccepted) acceptedCount += 1;
    if (isDismissed) dismissedCount += 1;

    const recipe = row.recipe_key?.trim();
    if (recipe) {
      const current = recipeStats.get(recipe) ?? { accepted: 0, dismissed: 0 };
      if (isAccepted) current.accepted += 1;
      if (isDismissed) current.dismissed += 1;
      recipeStats.set(recipe, current);
    }

    const format = row.suggested_format?.trim();
    if (format) {
      const current = formatStats.get(format) ?? { accepted: 0, dismissed: 0 };
      if (isAccepted) current.accepted += 1;
      if (isDismissed) current.dismissed += 1;
      formatStats.set(format, current);
    }
  }

  const preferredRecipes = [...recipeStats.entries()]
    .filter(([, s]) => s.accepted >= 2 && s.accepted > s.dismissed)
    .sort((a, b) => b[1].accepted - a[1].accepted)
    .map(([key]) => key)
    .slice(0, 3);

  const avoidRecipes = [...recipeStats.entries()]
    .filter(([, s]) => s.dismissed >= 2 && s.dismissed > s.accepted)
    .sort((a, b) => b[1].dismissed - a[1].dismissed)
    .map(([key]) => key)
    .slice(0, 3);

  const preferredFormats = [...formatStats.entries()]
    .filter(([, s]) => s.accepted >= 2 && s.accepted > s.dismissed)
    .sort((a, b) => b[1].accepted - a[1].accepted)
    .map(([key]) => key)
    .slice(0, 2);

  const guidance: string[] = [];
  if (preferredRecipes.length) {
    guidance.push(
      `User repeatedly selects ideas using these angles: ${preferredRecipes.join(", ")}.`,
    );
  }
  if (avoidRecipes.length) {
    guidance.push(
      `User repeatedly dismissed these angles, so avoid them unless strongly justified: ${avoidRecipes.join(", ")}.`,
    );
  }
  if (preferredFormats.length) {
    guidance.push(
      `User frequently acts on ${preferredFormats.map((f) => f.replaceAll("_", " ")).join(", ")} ideas.`,
    );
  }

  return {
    acceptedCount,
    dismissedCount,
    preferredRecipes,
    avoidRecipes,
    preferredFormats,
    guidance,
  };
}

function numericFact(facts: Record<string, unknown>, keys: string[]): number | null {
  for (const key of keys) {
    const value = facts[key];
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (typeof value === "string" && value.trim() && !Number.isNaN(Number(value))) {
      return Number(value);
    }
  }
  return null;
}

export function buildSeasonalAndWeatherTriggers(input: {
  dissection: BusinessDissection;
  signals: ContextSignal[];
  now?: Date;
}): {
  weatherTriggers: string[];
  seasonalTriggers: string[];
  sportsTriggers: string[];
} {
  const now = input.now ?? new Date();
  const month = now.getUTCMonth() + 1;
  const { dissection, signals } = input;

  const weatherTriggers: string[] = [];
  const seasonalTriggers: string[] = [];
  const sportsTriggers: string[] = [];

  const weatherSignals = signals.filter((signal) => signal.type === "WEATHER");
  for (const signal of weatherSignals.slice(0, 3)) {
    const tempMax = numericFact(signal.facts, [
      "tempMax",
      "temperatureMax",
      "temperature_2m_max",
      "maxTempC",
    ]);
    const tempMin = numericFact(signal.facts, [
      "tempMin",
      "temperatureMin",
      "temperature_2m_min",
      "minTempC",
    ]);
    const condition = String(
      signal.facts.condition ?? signal.facts.weatherLabel ?? signal.title,
    );

    if (tempMax !== null && tempMax >= 22) {
      if (dissection.isCafe && dissection.menuCapabilities.sellsIcedDrinks) {
        const items = dissection.menuCapabilities.icedDrinkItems.join(", ");
        weatherTriggers.push(
          `Warm forecast (${Math.round(tempMax)}°C, ${condition}) on ${signal.startsAt.slice(0, 10)}: spotlight verified iced drinks (${items || "iced coffee / cold brew"}).`,
        );
      } else if (dissection.isCafe) {
        weatherTriggers.push(
          `Warm forecast (${Math.round(tempMax)}°C, ${condition}) on ${signal.startsAt.slice(0, 10)}: suggest refreshing cold-drink or outdoor seating ideas (note: do not claim iced lattes are on menu unless verified).`,
        );
      } else if (dissection.isBar) {
        weatherTriggers.push(
          `Warm forecast (${Math.round(tempMax)}°C, ${condition}) on ${signal.startsAt.slice(0, 10)}: promote cold draughts, spritzes, or outdoor terrace/beer garden seating.`,
        );
      } else {
        weatherTriggers.push(
          `Warm weather forecast (${Math.round(tempMax)}°C, ${condition}) on ${signal.startsAt.slice(0, 10)}.`,
        );
      }
    } else if (tempMax !== null && tempMax <= 9) {
      if (dissection.isCafe) {
        const warmItems = dissection.menuCapabilities.hotSeasonalItems.join(", ");
        weatherTriggers.push(
          `Cold forecast (${Math.round(tempMax)}°C${tempMin !== null ? ` / low ${Math.round(tempMin)}°C` : ""}, ${condition}) on ${signal.startsAt.slice(0, 10)}: cosy indoor escape & hot drinks${warmItems ? ` (verified seasonal items: ${warmItems})` : ""}.`,
        );
      } else if (dissection.isBar) {
        weatherTriggers.push(
          `Cold forecast (${Math.round(tempMax)}°C, ${condition}) on ${signal.startsAt.slice(0, 10)}: cosy indoor atmosphere, comfort food/drinks, or live match viewing indoors.`,
        );
      }
    }
  }

  // Calendar / Seasonal triggers
  const isNorthernAutumn =
    dissection.hemisphere === "NORTHERN" ? month >= 9 && month <= 11 : month >= 3 && month <= 5;
  const isDecember = month === 12;

  if (isDecember) {
    if (dissection.isCafe) {
      const festive = dissection.menuCapabilities.hotSeasonalItems;
      seasonalTriggers.push(
        festive.length
          ? `December festive season: feature verified Christmas/winter drinks (${festive.join(", ")}) and festive treats.`
          : "December festive season: pitch a Christmas-themed drink or festive limited-time special post (clearly framed as a seasonal special idea if not yet on their menu).",
      );
    } else if (dissection.isBar) {
      seasonalTriggers.push(
        "December festive season: Christmas party bookings, festive cocktails/pints, and holiday fixture watch-parties.",
      );
    } else {
      seasonalTriggers.push("December festive / end-of-year seasonal relevance.");
    }
  } else if (isNorthernAutumn && dissection.isCafe) {
    const autumnItems = dissection.menuCapabilities.hotSeasonalItems;
    seasonalTriggers.push(
      autumnItems.length
        ? `Autumn season: spotlight verified autumn/spiced drinks (${autumnItems.join(", ")}).`
        : "Autumn season: suggest a cosy autumn warmer or pumpkin-spice style seasonal special post.",
    );
  }

  // Vertical playbooks for non-hospitality businesses (salon, fashion,
  // electronics, fitness). An evergreen rhythm angle keeps the feed active
  // between seasonal peaks; peak triggers fire in the relevant months.
  const isJanuary = month === 1;
  switch (dissection.venueArchetype) {
    case "salon_beauty":
      if (isDecember) {
        seasonalTriggers.push(
          "Festive beauty season: plan party-glam nails, festive hair colour and gift-card posts (only feature services the business actually offers).",
        );
      }
      seasonalTriggers.push(
        "Salon rhythm: before/after transformations, aftercare tips and booking-led posts keep the chair full between seasonal peaks.",
      );
      break;
    case "retail_fashion":
      if (isDecember) {
        seasonalTriggers.push(
          "Festive wardrobe: party outfits, gift guides and new arrivals (only feature stock the business actually carries).",
        );
      }
      seasonalTriggers.push(
        "Fashion rhythm: styling tips, capsule-wardrobe angles and new-drop announcements built around verified pieces.",
      );
      break;
    case "electronics":
      if (isDecember) {
        seasonalTriggers.push(
          "Festive tech: gift guides for verified product categories and trade-in/upgrade angles (never invent prices, deals or stock).",
        );
      }
      seasonalTriggers.push(
        "Electronics rhythm: honest comparisons, setup tips and use-case demos grounded in the catalogue actually sold.",
      );
      break;
    case "fitness_wellness":
      if (isDecember || isJanuary) {
        seasonalTriggers.push(
          isJanuary
            ? "New Year resolve season: challenge sign-ups, beginner-friendly plans and membership posts peak now."
            : "Festive fitness: 'stay active through the holidays' challenge ideas and January resolve prep posts.",
        );
      }
      seasonalTriggers.push(
        "Fitness rhythm: class highlights, member milestones and achievable training tips (no body-transformation claims without consent).",
      );
      break;
    default:
      break;
  }

  for (const signal of signals
    .filter((s) => s.type === "HOLIDAY" || s.type === "SEASON" || s.type === "MARKETING_MOMENT")
    .slice(0, 3)) {
    seasonalTriggers.push(
      `${signal.title} (${signal.startsAt.slice(0, 10)})${signal.matchReasons.length ? ` — ${signal.matchReasons[0]}` : ""}`,
    );
  }

  // Sports triggers
  const sportsSignals = signals.filter((signal) => signal.type === "SPORTS");
  if (dissection.isSportsVenue || sportsSignals.length > 0) {
    for (const fixture of sportsSignals.slice(0, 4)) {
      const competition = String(fixture.facts.competition ?? fixture.category);
      sportsTriggers.push(
        `Upcoming fixture: ${fixture.title} (${competition}) on ${fixture.startsAt.slice(0, 16).replace("T", " ")} UTC — ideal for matchday table booking, pint/food combo, or live-screen announcement.`,
      );
    }
    if (!sportsSignals.length && dissection.isSportsVenue) {
      const leagues = dissection.recommendedSportsLeagues
        .map((league) => league.name)
        .join(", ");
      sportsTriggers.push(
        `Sports bar in ${dissection.countryCode ?? "local market"} (no live fixtures cached yet): prioritise upcoming ${leagues} matchdays, big-screen atmosphere, and table booking posts.`,
      );
    }
  }

  return { weatherTriggers, seasonalTriggers, sportsTriggers };
}

export function buildAdaptiveIdeasContext(input: {
  dissection: BusinessDissection;
  signals: ContextSignal[];
  opportunitySummaries?: string[];
  outcomeLearning?: OutcomeLearningSummary | null;
  ideaHistory?: IdeaHistoryRow[];
  now?: Date;
}): AdaptiveIdeasContext {
  const triggers = buildSeasonalAndWeatherTriggers({
    dissection: input.dissection,
    signals: input.signals,
    now: input.now,
  });

  const historyLearning = summarizeIdeaHistory(input.ideaHistory ?? []);
  const outcomeGuidance = input.outcomeLearning?.guidance ?? [];
  const preferredFormats = [
    ...new Set([
      ...(input.outcomeLearning?.preferredFormats ?? []),
      ...historyLearning.preferredFormats,
    ]),
  ];

  const groundingRules: string[] = [
    `Venue dissection: ${input.dissection.venueArchetype.replaceAll("_", " ")}${input.dissection.countryCode ? ` (${input.dissection.countryCode})` : ""}.`,
  ];

  if (input.dissection.menuCapabilities.verifiedItems.length) {
    groundingRules.push(
      `Only refer to these verified menu/offering items as currently sold: ${input.dissection.menuCapabilities.verifiedItems.join(", ")}.`,
    );
  }
  if (input.dissection.isCafe && !input.dissection.menuCapabilities.sellsBrunch) {
    groundingRules.push(
      "This cafe appears focused on coffee/drinks without verified brunch dishes — do not invent brunch menu items.",
    );
  }
  if (input.dissection.isBar && !input.dissection.isSportsVenue) {
    groundingRules.push(
      "This bar is not classified as a sports bar — do not suggest live sports screening posts unless sports signals are explicitly present.",
    );
  }
  if (input.dissection.venueArchetype === "salon_beauty") {
    groundingRules.push(
      "Only reference beauty services the business verifiably offers — never invent treatments, prices, or results.",
    );
  }
  if (input.dissection.venueArchetype === "retail_fashion") {
    groundingRules.push(
      "Only feature clothing and stock the business verifiably carries — never invent brands, prices, or drops.",
    );
  }
  if (input.dissection.venueArchetype === "electronics") {
    groundingRules.push(
      "Only reference products, prices and deals the business verifiably sells — never invent specifications or stock.",
    );
  }
  if (input.dissection.venueArchetype === "fitness_wellness") {
    groundingRules.push(
      "Never promise body transformations or medical outcomes — keep claims to classes, coaching and community.",
    );
  }

  return {
    venueArchetype: input.dissection.venueArchetype,
    countryCode: input.dissection.countryCode,
    verifiedMenuItems: input.dissection.menuCapabilities.verifiedItems,
    weatherTriggers: triggers.weatherTriggers,
    seasonalTriggers: triggers.seasonalTriggers,
    sportsTriggers: triggers.sportsTriggers,
    opportunityTriggers: (input.opportunitySummaries ?? []).slice(0, 4),
    learningGuidance: [...outcomeGuidance, ...historyLearning.guidance],
    preferredFormats,
    preferredRecipes: historyLearning.preferredRecipes,
    avoidRecipes: historyLearning.avoidRecipes,
    groundingRules,
    learningStats: {
      acceptedCount: historyLearning.acceptedCount,
      dismissedCount: historyLearning.dismissedCount,
    },
  };
}
