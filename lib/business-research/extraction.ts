import "server-only";

import { extractMenuItemsFromMarkdown } from "./structured-extraction";

export type ExtractedBusinessFacts = {
  category: string | null;
  location: string | null;
  products: string[];
  services: string[];
  evidence: string;
};

const categoryPatterns: Array<[RegExp, string]> = [
  [/\b(?:beverage|hydration|flavou?red drinks?|soft drinks?|juice|smoothie)\b/i, "Beverage"],
  [/\b(?:restaurant|caf[eé]|coffee|bakery|menu|dessert|brunch)\b/i, "Food and hospitality"],
  [/\b(?:saas|software|platform|subscription)\b/i, "Software"],
  [/\b(?:plumber|electrician|cleaning|landscaping|repair)\b/i, "Local services"],
  [/\b(?:shop|collection|shipping|add to cart)\b/i, "Retail"],
];

function unique(values: string[]) {
  return [
    ...new Set(
      values
        .map((value) => value.replace(/\s+/g, " ").trim())
        .filter((value) => value.length > 2),
    ),
  ];
}

function offerings(text: string, expression: RegExp) {
  return unique(
    [...text.matchAll(expression)].flatMap((match) =>
      (match[1] ?? "").split(/,|\band\b|\//i).map((item) => item.slice(0, 120)),
    ),
  ).slice(0, 12);
}

/** Prefer coffee/drink items first for cafes, then food, then the rest. */
export function rankHospitalityOfferings(items: string[]) {
  const score = (name: string) => {
    const n = name.toLowerCase();
    if (/\b(?:coffee|espresso|flat white|latte|latt[eé]|cappuccino|americano|mocha|cortado|macchiato|brew)\b/i.test(n))
      return 0;
    if (/\b(?:matcha|tea|chai|hot chocolate|smoothie|milkshake)\b/i.test(n))
      return 1;
    if (/\b(?:croissant|pastry|pastries|bagel|muffin|cookie|brownie|toastie|sandwich|sarnie|brunch|cake)\b/i.test(n))
      return 2;
    if (/\b(?:cocktail|martini|wine|beer|prosecco)\b/i.test(n)) return 3;
    return 4;
  };
  return [...items].sort((a, b) => score(a) - score(b) || a.localeCompare(b));
}

export function extractBusinessFacts(sources: Array<{ extracted_text: string | null }>): ExtractedBusinessFacts {
  const rawMarkdown = sources
    .map((source) => String(source.extracted_text ?? ""))
    .join("\n")
    .slice(0, 80_000);
  const evidence = rawMarkdown.replace(/\s+/g, " ").slice(0, 60_000);
  const category =
    categoryPatterns.find(([pattern]) => pattern.test(evidence))?.[1] ?? null;

  const menuItems = extractMenuItemsFromMarkdown(rawMarkdown);
  const listedProducts = offerings(
    evidence,
    /(?:products?|menu|collections?)\s*(?:includes?|:|–|-)\s*([^.!?]{3,300})/gi,
  );
  const services = offerings(
    evidence,
    /(?:services?|we offer|our expertise)\s*(?:includes?|:|–|-)\s*([^.!?]{3,300})/gi,
  );

  // Category-aware seeds only when the site clearly talks about them and menu is thin.
  const categoryHints: string[] = [];
  if (
    menuItems.length < 3 &&
    /(?:coffee|caf[eé]|espresso)/i.test(evidence)
  ) {
    if (/\bcoffee\b/i.test(evidence)) categoryHints.push("Coffee");
    if (/\b(?:pastry|pastries|croissant|bakery)\b/i.test(evidence))
      categoryHints.push("Pastries");
    if (/\bbrunch\b/i.test(evidence)) categoryHints.push("Brunch");
    if (/\bcocktail/i.test(evidence)) categoryHints.push("Cocktails");
  }

  const products = rankHospitalityOfferings(
    unique([...menuItems, ...listedProducts, ...categoryHints]),
  ).slice(0, 20);

  const location =
    evidence
      .match(
        /\b(?:based in|located in|visit us in|in)\s+([A-Z][A-Za-z .'-]{2,40})/i,
      )?.[1]
      ?.trim()
      .replace(/[.,;:]+$/, "") ?? null;
  return { category, location, products, services, evidence };
}
