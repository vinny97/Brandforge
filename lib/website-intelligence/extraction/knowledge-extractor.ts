import type { CrawledWebsite, ExtractedKnowledge } from "../types";

const BUSINESS_TYPES: Array<[RegExp, string]> = [
  [/\b(sports bar|match day|live sport)\b/i, "SPORTS_BAR"],
  [/\b(restaurant|dining|bistro)\b/i, "RESTAURANT"],
  [/\b(cafe|café|coffee shop)\b/i, "CAFE"],
  [/\b(gym|fitness|personal training)\b/i, "GYM"],
  [/\b(salon|hairdresser|barber)\b/i, "SALON"],
  [/\b(dentist|dental)\b/i, "DENTIST"],
  [/\b(hotel|rooms|accommodation)\b/i, "HOTEL"],
  [/\b(shop|store|retail)\b/i, "RETAIL"],
];

export class KnowledgeExtractorService {
  extract(website: CrawledWebsite): ExtractedKnowledge {
    const evidence = website.pages
      .map((page) =>
        [page.title, page.description, ...page.headings, page.bodyText].join(
          " ",
        ),
      )
      .join("\n")
      .slice(0, 250_000);
    const businessType =
      BUSINESS_TYPES.find(([pattern]) => pattern.test(evidence))?.[1] ?? null;
    const productPages = website.pages.filter((page) =>
      /(product|shop|collection|menu)/i.test(`${page.pageType} ${page.url}`),
    );
    const servicePages = website.pages.filter((page) =>
      /(service|pricing)/i.test(`${page.pageType} ${page.url}`),
    );
    const sourceFor = (
      name: string,
      pages: CrawledWebsite["pages"],
      fallback: string,
    ) =>
      pages.find((page) =>
        `${page.title ?? ""} ${page.headings.join(" ")} ${page.bodyText}`
          .toLowerCase()
          .includes(name.toLowerCase()),
      )?.url ?? fallback;
    const fallbackUrl = website.pages[0]?.url ?? "";

    return {
      businessType,
      description: website.description ?? null,
      products: website.products.map((product) => ({
        name: product.name,
        description: product.description ?? null,
        category: null,
        imageUrl: null,
        sourceUrl: sourceFor(product.name, productPages, fallbackUrl),
      })),
      services: website.services.map((service) => ({
        name: service.name,
        description: service.description ?? null,
        sourceUrl: sourceFor(service.name, servicePages, fallbackUrl),
      })),
      audiences: website.audienceClues,
      tone: this.detectTone(evidence),
      callsToAction: website.callsToAction,
    };
  }

  private detectTone(text: string) {
    if (/\b(luxury|exclusive|bespoke|refined)\b/i.test(text)) return "Luxury";
    if (/\b(fun|playful|exciting|bold)\b/i.test(text)) return "Playful";
    if (/\b(expert|professional|trusted|reliable)\b/i.test(text))
      return "Professional";
    if (/\b(welcome|friendly|community|together)\b/i.test(text))
      return "Friendly";
    return "Clear and approachable";
  }
}
