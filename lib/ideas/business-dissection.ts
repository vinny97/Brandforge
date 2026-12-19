import type { BusinessClassification } from "@/lib/content-intelligence/types";
import type { ContextSport, SportsEntityType } from "@/lib/context-hub/types";

export const venueArchetypes = [
  "sports_bar",
  "cocktail_bar",
  "pub",
  "brunch_cafe",
  "specialty_coffee_only",
  "bakery_cafe",
  "restaurant",
  "hospitality_other",
  "salon_beauty",
  "retail_fashion",
  "electronics",
  "fitness_wellness",
  "non_hospitality",
] as const;

export type VenueArchetype = (typeof venueArchetypes)[number];

export type DissectionOfferingInput = {
  name: string;
  description?: string | null;
  type?: string | null;
  category?: string | null;
};

export type DissectionSeasonalProductInput = {
  productName: string;
  seasonOrEvent?: string | null;
  activeMonths?: number[];
};

export type DissectionInput = {
  brand: {
    name: string;
    industry?: string | null;
    shortDescription?: string | null;
    detailedDescription?: string | null;
    websiteUrl?: string | null;
    countryCode?: string | null;
  };
  products?: DissectionOfferingInput[];
  seasonalProducts?: DissectionSeasonalProductInput[];
  facts?: Array<{ key?: string; value: string }>;
  pages?: Array<{ url?: string; title?: string | null; content?: string | null }>;
  classification?: BusinessClassification | null;
};

export type DefaultSportLeague = {
  sport: ContextSport;
  entityType: SportsEntityType;
  provider: "THESPORTSDB";
  providerEntityId: string;
  name: string;
  priority: number;
};

export type BusinessDissection = {
  venueArchetype: VenueArchetype;
  isHospitality: boolean;
  isBar: boolean;
  isCafe: boolean;
  isSportsVenue: boolean;
  countryCode: string | null;
  hemisphere: "NORTHERN" | "SOUTHERN";
  evidence: string[];
  menuCapabilities: {
    sellsIcedDrinks: boolean;
    sellsHotSeasonalDrinks: boolean;
    sellsBrunch: boolean;
    sellsAlcohol: boolean;
    icedDrinkItems: string[];
    hotSeasonalItems: string[];
    brunchItems: string[];
    alcoholItems: string[];
    verifiedItems: string[];
  };
  recommendedSportsLeagues: DefaultSportLeague[];
};

const SOUTHERN_COUNTRIES = new Set([
  "AU",
  "NZ",
  "ZA",
  "AR",
  "BR",
  "CL",
  "UY",
  "PE",
  "CO",
]);

const ICED_DRINK_PATTERN =
  /\b(?:iced\s+(?:[a-z]+\s+){0,2}(?:latte|coffee|americano|mocha|matcha|chai|tea)|cold\s+brew|nitro\s+cold\s+brew|frapp[eé]|frozen\s+coffee|iced\s+drinks?)\b/i;

const HOT_SEASONAL_PATTERN =
  /\b(?:pumpkin\s+spice|psl|gingerbread|eggnog|peppermint\s+mocha|christmas|xmas|festive|winter\s+warmer|spiced\s+latte|mulled\s+(?:wine|cider)|hot\s+chocolate|chai\s+latte|cinnamon\s+latte)\b/i;

const BRUNCH_PATTERN =
  /\b(?:brunch|breakfast|eggs?\s+benedict|avocado\s+toast|pancakes?|waffles?|shakshuka|french\s+toast|full\s+english|fry[- ]?up|granola\s+bowl|acai)\b/i;

const ALCOHOL_PATTERN =
  /\b(?:cocktail|pint|lager|ipa|ale|draft|draught|craft\s+beer|wine|prosecco|champagne|gin|whisky|whiskey|tequila|spirit|happy\s+hour)\b/i;

const SPORTS_BAR_PATTERN =
  /\b(?:sports?\s+bar|live\s+sports?|sky\s+sports?|tnt\s+sports?|bt\s+sport|big\s+screens?|hd\s+screens?|match\s*day|watch\s+the\s+game|premier\s+league|champions\s+league|nfl\s+sunday|nba|mlb|ufc|boxing\s+night|fixture)\b/i;

const COCKTAIL_BAR_PATTERN =
  /\b(?:cocktail\s+bar|mixology|speakeasy|craft\s+cocktails?|wine\s+bar|gin\s+bar|cocktail\s+menu)\b/i;

const PUB_PATTERN =
  /\b(?:gastropub|taproom|craft\s+beer|cask\s+ale|sunday\s+roast|beer\s+garden|local\s+pub|public\s+house|\bpub\b)\b/i;

const BAKERY_PATTERN =
  /\b(?:bakery|patisserie|sourdough|croissant|pastry|pastries|artisan\s+bread|cakes?)\b/i;

const COFFEE_PATTERN =
  /\b(?:cafe|café|coffee\s+shop|espresso\s+bar|specialty\s+coffee|roastery|barista|flat\s+white|cappuccino|latte)\b/i;

const BAR_GENERAL_PATTERN = /\b(?:bar|tavern|lounge|nightlife|taproom)\b/i;

const RESTAURANT_PATTERN =
  /\b(?:restaurant|bistro|trattoria|kitchen|dining|dinner\s+menu|tasting\s+menu)\b/i;

const SALON_BEAUTY_PATTERN =
  /\b(?:hair\s+salon|hairdresser|hair\s+stylist|barber(?:ing)?|nail\s+(?:bar|studio|tech(?:nician)?)|manicure|pedicure|beauty\s+(?:salon|studio|therapy)|eyelash|lash\s+(?:extensions?|tech(?:nician)?)|brow\s+(?:shaping|studio|laminat)|aesthetics|esthetician|hair\s+and\s+beauty|unisex\s+salon)\b/i;

const RETAIL_FASHION_PATTERN =
  /\b(?:clothing|fashion\s+(?:boutique|store|retail)|boutique|apparel|streetwear|vintage\s+clothes|clothes?\s+shop|outfit|dress\s+shop)\b/i;

const ELECTRONICS_PATTERN =
  /\b(?:consumer\s+electronics|electronics\s+(?:store|shop|retail)|tech\s+store|mobile\s+phone\s+shop|phone\s+accessories|laptop(?:s)?\s+(?:sales?|repair)|computer\s+shop|gadget|smartphone\s+dealer)\b/i;

const FITNESS_WELLNESS_PATTERN =
  /\b(?:gym|fitness\s+(?:studio|centre|center|class)|health\s+(?:club|centre|center)|yoga|pilates|crossfit|personal\s+train(?:ing|er)|fitness\s+coach|martial\s+arts|dance\s+studio|wellness\s+studio)\b/i;

export function normalizeCountryCode(
  value: string | null | undefined,
): string | null {
  const trimmed = value?.trim().toUpperCase();
  if (!trimmed) return null;
  if (trimmed === "UK" || trimmed === "UNITED KINGDOM") return "GB";
  if (
    trimmed === "USA" ||
    trimmed === "UNITED STATES" ||
    trimmed === "UNITED STATES OF AMERICA"
  )
    return "US";
  if (/^[A-Z]{2}$/.test(trimmed)) return trimmed;
  return null;
}

function inferCountryCode(input: DissectionInput, corpus: string): string | null {
  const explicit = normalizeCountryCode(input.brand.countryCode);
  if (explicit) return explicit;

  const url = input.brand.websiteUrl?.toLowerCase() ?? "";
  if (url.includes(".co.uk") || url.includes(".uk/")) return "GB";
  if (url.includes(".com.au")) return "AU";
  if (url.includes(".ca/")) return "CA";

  if (/\b(?:uk|london|manchester|birmingham|leeds|glasgow|edinburgh|£)\b/i.test(corpus))
    return "GB";
  if (/\b(?:usa|united states|new york|los angeles|chicago|texas|austin|\$\d)\b/i.test(corpus))
    return "US";
  return null;
}

export function defaultSportsLeaguesForCountry(
  countryCode: string | null | undefined,
): DefaultSportLeague[] {
  const code = normalizeCountryCode(countryCode);
  if (code === "US") {
    return [
      {
        sport: "BASKETBALL",
        entityType: "LEAGUE",
        provider: "THESPORTSDB",
        providerEntityId: "4387",
        name: "NBA",
        priority: 5,
      },
      {
        sport: "BASEBALL",
        entityType: "LEAGUE",
        provider: "THESPORTSDB",
        providerEntityId: "4424",
        name: "MLB",
        priority: 4,
      },
      {
        sport: "AMERICAN_FOOTBALL",
        entityType: "LEAGUE",
        provider: "THESPORTSDB",
        providerEntityId: "4391",
        name: "NFL",
        priority: 5,
      },
      {
        sport: "FOOTBALL",
        entityType: "LEAGUE",
        provider: "THESPORTSDB",
        providerEntityId: "4346",
        name: "American Major League Soccer",
        priority: 3,
      },
    ];
  }
  if (code === "GB") {
    return [
      {
        sport: "FOOTBALL",
        entityType: "LEAGUE",
        provider: "THESPORTSDB",
        providerEntityId: "4328",
        name: "English Premier League",
        priority: 5,
      },
      {
        sport: "FOOTBALL",
        entityType: "LEAGUE",
        provider: "THESPORTSDB",
        providerEntityId: "4480",
        name: "UEFA Champions League",
        priority: 4,
      },
      {
        sport: "BOXING",
        entityType: "PROMOTION",
        provider: "THESPORTSDB",
        providerEntityId: "4445",
        name: "Boxing",
        priority: 3,
      },
      {
        sport: "F1",
        entityType: "SERIES",
        provider: "THESPORTSDB",
        providerEntityId: "4370",
        name: "Formula 1",
        priority: 3,
      },
    ];
  }
  return [
    {
      sport: "FOOTBALL",
      entityType: "LEAGUE",
      provider: "THESPORTSDB",
      providerEntityId: "4328",
      name: "English Premier League",
      priority: 4,
    },
    {
      sport: "FOOTBALL",
      entityType: "LEAGUE",
      provider: "THESPORTSDB",
      providerEntityId: "4480",
      name: "UEFA Champions League",
      priority: 4,
    },
    {
      sport: "F1",
      entityType: "SERIES",
      provider: "THESPORTSDB",
      providerEntityId: "4370",
      name: "Formula 1",
      priority: 3,
    },
  ];
}

function matchOfferingItems(
  offerings: Array<{ label: string; text: string }>,
  pattern: RegExp,
): string[] {
  const matched = offerings
    .filter((item) => pattern.test(item.text))
    .map((item) => item.label.trim())
    .filter(Boolean);
  return [...new Set(matched)];
}

export function dissectBusiness(input: DissectionInput): BusinessDissection {
  const products = input.products ?? [];
  const seasonalProducts = input.seasonalProducts ?? [];
  const facts = input.facts ?? [];
  const pages = input.pages ?? [];

  const offeringEntries = [
    ...products.map((item) => ({
      label: item.name,
      text: [item.name, item.description, item.category]
        .filter(Boolean)
        .join(" "),
    })),
    ...seasonalProducts.map((item) => ({
      label: item.productName,
      text: [item.productName, item.seasonOrEvent].filter(Boolean).join(" "),
    })),
  ];

  const corpus = [
    input.brand.name,
    input.brand.industry,
    input.brand.shortDescription,
    input.brand.detailedDescription,
    input.classification?.industry,
    ...offeringEntries.map((entry) => entry.text),
    ...facts.map((fact) => `${fact.key ?? ""} ${fact.value}`),
    ...pages.flatMap((page) => [page.url, page.title, page.content]),
  ]
    .filter((value): value is string => Boolean(value))
    .join(" ");

  const icedDrinkItems = matchOfferingItems(offeringEntries, ICED_DRINK_PATTERN);
  const hotSeasonalItems = matchOfferingItems(
    offeringEntries,
    HOT_SEASONAL_PATTERN,
  );
  const brunchItems = matchOfferingItems(offeringEntries, BRUNCH_PATTERN);
  const alcoholItems = matchOfferingItems(offeringEntries, ALCOHOL_PATTERN);

  const hasSportsBarSignals = SPORTS_BAR_PATTERN.test(corpus);
  const hasCocktailBarSignals = COCKTAIL_BAR_PATTERN.test(corpus);
  const hasPubSignals = PUB_PATTERN.test(corpus);
  const hasBrunchSignals =
    BRUNCH_PATTERN.test(corpus) || brunchItems.length > 0;
  const hasBakerySignals = BAKERY_PATTERN.test(corpus);
  const hasCoffeeSignals = COFFEE_PATTERN.test(corpus);
  const hasBarSignals =
    BAR_GENERAL_PATTERN.test(corpus) || alcoholItems.length > 0;
  const hasRestaurantSignals = RESTAURANT_PATTERN.test(corpus);
  const hasSalonSignals = SALON_BEAUTY_PATTERN.test(corpus);
  const hasFashionSignals = RETAIL_FASHION_PATTERN.test(corpus);
  const hasElectronicsSignals = ELECTRONICS_PATTERN.test(corpus);
  const hasFitnessSignals = FITNESS_WELLNESS_PATTERN.test(corpus);

  const isHospitalityModel =
    input.classification?.businessModel === "hospitality" ||
    hasSportsBarSignals ||
    hasCocktailBarSignals ||
    hasPubSignals ||
    hasCoffeeSignals ||
    hasBarSignals ||
    hasRestaurantSignals;

  const evidence: string[] = [];
  let venueArchetype: VenueArchetype = "non_hospitality";

  if (isHospitalityModel) {
    if (hasSportsBarSignals && (hasBarSignals || hasPubSignals)) {
      venueArchetype = "sports_bar";
      evidence.push("Detected sports bar / live match viewing signals.");
    } else if (hasCocktailBarSignals) {
      venueArchetype = "cocktail_bar";
      evidence.push("Detected cocktail / mixology bar signals.");
    } else if (hasPubSignals) {
      venueArchetype = "pub";
      evidence.push("Detected pub / taproom signals.");
    } else if (hasCoffeeSignals && hasBrunchSignals) {
      venueArchetype = "brunch_cafe";
      evidence.push("Detected cafe with brunch/breakfast offerings.");
    } else if (hasCoffeeSignals && hasBakerySignals) {
      venueArchetype = "bakery_cafe";
      evidence.push("Detected bakery and coffee shop offerings.");
    } else if (hasCoffeeSignals) {
      venueArchetype = "specialty_coffee_only";
      evidence.push(
        "Detected coffee/espresso focus without brunch or full kitchen signals.",
      );
    } else if (hasBarSignals) {
      venueArchetype = "cocktail_bar";
      evidence.push("Detected bar / drinks venue signals.");
    } else if (hasRestaurantSignals) {
      venueArchetype = "restaurant";
      evidence.push("Detected restaurant / dining signals.");
    } else {
      venueArchetype = "hospitality_other";
      evidence.push("Classified as hospitality venue.");
    }
  } else if (hasSalonSignals) {
    venueArchetype = "salon_beauty";
    evidence.push("Detected hair/beauty salon signals.");
  } else if (hasFashionSignals) {
    venueArchetype = "retail_fashion";
    evidence.push("Detected clothing/fashion retail signals.");
  } else if (hasElectronicsSignals) {
    venueArchetype = "electronics";
    evidence.push("Detected electronics retail signals.");
  } else if (hasFitnessSignals) {
    venueArchetype = "fitness_wellness";
    evidence.push("Detected fitness/wellness studio signals.");
  }

  const isBar =
    venueArchetype === "sports_bar" ||
    venueArchetype === "cocktail_bar" ||
    venueArchetype === "pub";
  const isCafe =
    venueArchetype === "brunch_cafe" ||
    venueArchetype === "specialty_coffee_only" ||
    venueArchetype === "bakery_cafe";
  const isSportsVenue = venueArchetype === "sports_bar";

  const countryCode = inferCountryCode(input, corpus);
  const hemisphere =
    countryCode && SOUTHERN_COUNTRIES.has(countryCode)
      ? "SOUTHERN"
      : "NORTHERN";

  const verifiedItems = [
    ...new Set(offeringEntries.map((item) => item.label.trim()).filter(Boolean)),
  ].slice(0, 24);

  return {
    venueArchetype,
    isHospitality: isHospitalityModel,
    isBar,
    isCafe,
    isSportsVenue,
    countryCode,
    hemisphere,
    evidence,
    menuCapabilities: {
      sellsIcedDrinks:
        icedDrinkItems.length > 0 || ICED_DRINK_PATTERN.test(corpus),
      sellsHotSeasonalDrinks:
        hotSeasonalItems.length > 0 || HOT_SEASONAL_PATTERN.test(corpus),
      sellsBrunch: hasBrunchSignals,
      sellsAlcohol: alcoholItems.length > 0 || ALCOHOL_PATTERN.test(corpus),
      icedDrinkItems,
      hotSeasonalItems,
      brunchItems,
      alcoholItems,
      verifiedItems,
    },
    recommendedSportsLeagues: isSportsVenue
      ? defaultSportsLeaguesForCountry(countryCode)
      : [],
  };
}
