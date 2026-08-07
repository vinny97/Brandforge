import "server-only";

export type ExtractedBusinessFacts = {
  category: string | null;
  location: string | null;
  products: string[];
  services: string[];
  evidence: string;
};

const categoryPatterns: Array<[RegExp, string]> = [
  [/\b(?:beverage|hydration|flavou?red drinks?|soft drinks?|juice|smoothie)\b/i, "Beverage"],
  [/\b(?:restaurant|cafe|coffee|bakery|menu|dessert)\b/i, "Food and hospitality"],
  [/\b(?:saas|software|platform|subscription)\b/i, "Software"],
  [/\b(?:plumber|electrician|cleaning|landscaping|repair)\b/i, "Local services"],
  [/\b(?:shop|collection|shipping|add to cart)\b/i, "Retail"],
];

function unique(values: string[]) {
  return [...new Set(values.map((value) => value.replace(/\s+/g, " ").trim()).filter((value) => value.length > 2))];
}

function offerings(text: string, expression: RegExp) {
  return unique(
    [...text.matchAll(expression)].flatMap((match) =>
      (match[1] ?? "").split(/,|\band\b|\//i).map((item) => item.slice(0, 120)),
    ),
  ).slice(0, 12);
}

export function extractBusinessFacts(sources: Array<{ extracted_text: string | null }>): ExtractedBusinessFacts {
  const evidence = sources
    .map((source) => String(source.extracted_text ?? ""))
    .join("\n")
    .replace(/\s+/g, " ")
    .slice(0, 60_000);
  const category = categoryPatterns.find(([pattern]) => pattern.test(evidence))?.[1] ?? null;
  const products = offerings(
    evidence,
    /(?:products?|menu|collections?)\s*(?:includes?|:|–|-)\s*([^.!?]{3,300})/gi,
  );
  const services = offerings(
    evidence,
    /(?:services?|we offer|our expertise)\s*(?:includes?|:|–|-)\s*([^.!?]{3,300})/gi,
  );
  const location =
    evidence.match(/\b(?:based in|located in|visit us in)\s+([A-Z][A-Za-z .'-]{2,80})/i)?.[1]?.trim().replace(/[.,;:]+$/, "") ?? null;
  return { category, location, products, services, evidence };
}
