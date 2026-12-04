/**
 * Structured extraction from website page markdown.
 * Findings always carry source URLs for attribution.
 */

export type ExtractedFinding = {
  value: string;
  sourceUrl: string;
  sourceText?: string;
  confidenceScore: number;
  extractionMethod: string;
};

export type ExtractedProduct = {
  name: string;
  description?: string;
  features: string[];
  benefits: string[];
  sourceUrls: string[];
  confidenceScore: number;
};

export type ExtractedService = {
  name: string;
  description?: string;
  benefits: string[];
  sourceUrls: string[];
  confidenceScore: number;
};

export type ExtractedFaq = {
  question: string;
  answer: string;
  category?: string;
  sourceUrl: string;
  confidenceScore: number;
};

export type ExtractedTestimonial = {
  quote: string;
  customerName?: string;
  sourceUrl: string;
  confidenceScore: number;
  verifiedForMarketingUse: boolean;
};

export type ExtractedOffer = {
  value: string;
  sourceUrl: string;
  confidenceScore: number;
};

export type PageStructuredExtraction = {
  products: ExtractedProduct[];
  services: ExtractedService[];
  features: ExtractedFinding[];
  benefits: ExtractedFinding[];
  valuePropositions: ExtractedFinding[];
  faqs: ExtractedFaq[];
  testimonials: ExtractedTestimonial[];
  offers: ExtractedOffer[];
  targetAudiences: ExtractedFinding[];
  useCases: ExtractedFinding[];
  locations: ExtractedFinding[];
  extractionConfidence: number;
};

export type WebsiteContentOpportunity = {
  title: string;
  summary: string;
  opportunityType:
    | "PRODUCT"
    | "SERVICE"
    | "FEATURE"
    | "BENEFIT"
    | "FAQ"
    | "OBJECTION"
    | "TESTIMONIAL"
    | "PROOF"
    | "OFFER"
    | "USE_CASE"
    | "PROCESS";
  sourceUrls: string[];
  recommendedFormats: Array<"STATIC" | "CAROUSEL">;
  relevanceScore: number;
  evidenceConfidence: number;
};

function clean(value: string, max = 240) {
  return value.replace(/\s+/g, " ").trim().slice(0, max);
}

function uniqueBy<T>(items: T[], key: (item: T) => string) {
  const seen = new Set<string>();
  return items.filter((item) => {
    const id = key(item).toLowerCase();
    if (!id || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

function stripMarkdown(value: string) {
  return value
    .replace(/!\[[^\]]*]\([^)]+\)/g, " ")
    .replace(/\[[^\]]*]\([^)]+\)/g, "$1")
    .replace(/[#>*_`]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function headingSections(markdown: string) {
  const lines = markdown.split(/\r?\n/);
  const sections: Array<{ heading: string; body: string }> = [];
  let heading = "Page";
  let body: string[] = [];
  for (const line of lines) {
    const match = line.match(/^#{1,3}\s+(.+)$/);
    if (match) {
      if (body.length)
        sections.push({ heading, body: body.join("\n").slice(0, 4_000) });
      heading = clean(match[1]!, 160);
      body = [];
    } else body.push(line);
  }
  if (body.length)
    sections.push({ heading, body: body.join("\n").slice(0, 4_000) });
  return sections;
}

/** Menu section labels — never products (e.g. "From the Café", "The Menu"). */
function isMenuSectionChrome(heading: string) {
  return /^(?:from\s+the\s+|the\s+menu\b|menu\b|our\s+menu\b|food\s+menu\b|drinks?\s+menu\b|welcome\s+to\b)/i.test(
    heading.trim(),
  );
}

/**
 * Pull real menu items from hospitality pages.
 * Sites like cafes use ### section chrome + #### item names (with prices on next line).
 */
export function extractMenuItemsFromMarkdown(markdown: string): string[] {
  const lines = markdown.split(/\r?\n/);
  const items: string[] = [];
  let inMenuContext = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? "";
    const h3 = line.match(/^#{1,3}\s+(.+)$/);
    if (h3) {
      const title = clean(h3[1]!, 120);
      inMenuContext =
        /menu|caf[eé]|kitchen|bar|food|drink|brunch|bakery|coffee|cocktail/i.test(
          title,
        ) || isMenuSectionChrome(title);
      continue;
    }
    // h4+ item titles: #### Flat White / #### The Smoked Salmon Bagel
    const h4 = line.match(/^#{4,6}\s+(.+)$/);
    if (h4) {
      const name = clean(
        h4[1]!.replace(/[.…]+$/g, "").replace(/^\d+[\).]\s*/, ""),
        80,
      );
      if (!name || name.length < 2 || name.length > 70) continue;
      if (isMenuSectionChrome(name)) continue;
      if (/about|contact|story|team|visit|event|hire|subscribe|privacy/i.test(name))
        continue;
      // Prefer items that look like food/drink names (not paragraphs).
      if (name.split(/\s+/).length > 10) continue;
      // Next line often a price — strong menu signal.
      const next = (lines[i + 1] ?? "").trim();
      const priceNext = /^(?:£|\$|€)?\s*\d+(?:[.,]\d{1,2})?(?:\s*\/\s*\d+)*\s*$/.test(
        next,
      );
      if (inMenuContext || priceNext) {
        items.push(name);
      }
      continue;
    }
  }

  // Fallback: "Item Name" lines followed by a bare price (common menus).
  if (items.length < 3) {
    for (let i = 0; i < lines.length - 1; i++) {
      const name = clean(stripMarkdown(lines[i] ?? ""), 80);
      const price = (lines[i + 1] ?? "").trim();
      if (
        name.length >= 3 &&
        name.length <= 60 &&
        name.split(/\s+/).length <= 8 &&
        /^(?:£|\$|€)?\s*\d+(?:[.,]\d{1,2})?\s*$/.test(price) &&
        !isMenuSectionChrome(name)
      ) {
        items.push(name);
      }
    }
  }

  return uniqueBy(
    items.map((name) => ({ name })),
    (item) => item.name,
  )
    .map((item) => item.name)
    .slice(0, 30);
}

function classifyFaq(question: string) {
  const q = question.toLowerCase();
  if (/price|cost|plan|fee|how much/.test(q)) return "pricing";
  if (/how (do|does|to)|setup|install|start/.test(q)) return "how_it_works";
  if (/deliver|ship|timeline|how long/.test(q)) return "delivery";
  if (/safe|secure|trust|guarantee|refund/.test(q)) return "trust";
  if (/support|help|contact/.test(q)) return "support";
  if (/vs|versus|difference|compare/.test(q)) return "comparison";
  if (/why|worth|should i/.test(q)) return "objection";
  return "product_usage";
}

/** Extract structured entities from one page's markdown. */
export function extractStructuredFromPage(input: {
  url: string;
  pageType?: string;
  markdown?: string | null;
  title?: string | null;
}): PageStructuredExtraction {
  const markdown = (input.markdown ?? "").slice(0, 30_000);
  const text = stripMarkdown(markdown);
  const pageType = (input.pageType ?? "other").toLowerCase();
  const sections = headingSections(markdown);

  const products: ExtractedProduct[] = [];
  const services: ExtractedService[] = [];
  const features: ExtractedFinding[] = [];
  const benefits: ExtractedFinding[] = [];
  const valuePropositions: ExtractedFinding[] = [];
  const faqs: ExtractedFaq[] = [];
  const testimonials: ExtractedTestimonial[] = [];
  const offers: ExtractedOffer[] = [];
  const targetAudiences: ExtractedFinding[] = [];
  const useCases: ExtractedFinding[] = [];
  const locations: ExtractedFinding[] = [];

  // Hospitality first: real menu SKUs (Flat White, croissants) not section chrome.
  for (const menuItem of extractMenuItemsFromMarkdown(markdown)) {
    products.push({
      name: menuItem,
      features: [],
      benefits: [],
      sourceUrls: [input.url],
      confidenceScore: 0.8,
    });
  }

  for (const section of sections) {
    const heading = section.heading;
    const body = stripMarkdown(section.body);
    if (!body && !heading) continue;
    const combined = `${heading} ${body}`.toLowerCase();

    // Never promote menu section labels ("From the Café") as products.
    if (isMenuSectionChrome(heading)) continue;

    // Avoid matching "shop" inside "coffee shop" prose — require clearer product signals.
    const productSignal =
      /\b(?:products?|collections?|skus?|our range|shop now|add to cart)\b/i.test(
        combined,
      ) || pageType === "product";
    if (productSignal) {
      if (
        heading.length > 2 &&
        heading.length < 80 &&
        !/about|contact|faq|privacy|terms|menu|caf[eé]|kitchen|bar\b/i.test(
          heading,
        )
      ) {
        products.push({
          name: heading,
          description: body.slice(0, 400) || undefined,
          features: [],
          benefits: [],
          sourceUrls: [input.url],
          confidenceScore: pageType === "product" ? 0.75 : 0.55,
        });
      }
    }

    if (
      /\b(?:services?|treatments?|solutions?|we help|consult)\b/i.test(
        combined,
      ) ||
      pageType === "service"
    ) {
      if (
        heading.length > 2 &&
        heading.length < 80 &&
        !/about|contact|faq|privacy|terms/i.test(heading) &&
        !isMenuSectionChrome(heading)
      ) {
        services.push({
          name: heading,
          description: body.slice(0, 400) || undefined,
          benefits: [],
          sourceUrls: [input.url],
          confidenceScore: pageType === "service" ? 0.75 : 0.55,
        });
      }
    }

    if (/feature|capability|what you get|includes/.test(combined)) {
      for (const line of section.body.split(/\n/)) {
        const bullet = line.match(/^\s*[-*•]\s+(.+)$/);
        if (!bullet?.[1]) continue;
        const value = clean(stripMarkdown(bullet[1]), 180);
        if (value.length < 8) continue;
        features.push({
          value,
          sourceUrl: input.url,
          sourceText: value,
          confidenceScore: 0.6,
          extractionMethod: "markdown_list",
        });
      }
    }

    if (/benefit|why (us|choose)|outcomes?|results?/.test(combined)) {
      for (const line of section.body.split(/\n/)) {
        const bullet = line.match(/^\s*[-*•]\s+(.+)$/);
        if (!bullet?.[1]) continue;
        const value = clean(stripMarkdown(bullet[1]), 180);
        if (value.length < 8) continue;
        benefits.push({
          value,
          sourceUrl: input.url,
          sourceText: value,
          confidenceScore: 0.55,
          extractionMethod: "markdown_list",
        });
      }
    }

    // FAQ: question heading or question line, followed by answer body.
    {
      if (heading.endsWith("?") && heading.length < 200) {
        const answer = clean(body, 500);
        if (answer.length >= 12) {
          faqs.push({
            question: clean(heading, 200),
            answer,
            category: classifyFaq(heading),
            sourceUrl: input.url,
            confidenceScore: 0.75,
          });
        }
      }
      const lines = section.body
        .split(/\r?\n/)
        .map((line) => stripMarkdown(line))
        .filter(Boolean);
      for (let index = 0; index < lines.length; index += 1) {
        const line = lines[index] ?? "";
        if (!line.includes("?") || line.length > 200) continue;
        const question = clean(line.replace(/^\*+\s*|\*+$/g, ""), 200);
        if (!question.endsWith("?")) continue;
        const answerParts: string[] = [];
        for (let cursor = index + 1; cursor < lines.length; cursor += 1) {
          const next = lines[cursor] ?? "";
          if (next.endsWith("?") && next.length < 200) break;
          answerParts.push(next);
          if (answerParts.join(" ").length > 400) break;
        }
        const answer = clean(answerParts.join(" "), 500);
        if (answer.length < 12) continue;
        faqs.push({
          question,
          answer,
          category: classifyFaq(question),
          sourceUrl: input.url,
          confidenceScore: 0.7,
        });
      }
    }

    if (/testimonial|review|what (our )?clients?|customers? say/.test(combined)) {
      const quotes = [
        ...section.body.matchAll(/[“"]([^”"]{24,400})[”"]/g),
      ];
      for (const match of quotes.slice(0, 6)) {
        const quote = clean(match[1] ?? "", 400);
        if (quote.length < 24) continue;
        testimonials.push({
          quote,
          sourceUrl: input.url,
          confidenceScore: 0.55,
          verifiedForMarketingUse: false,
        });
      }
    }
  }

  for (const match of text.matchAll(
    /\b(?:for|built for|designed for|helps)\s+([A-Za-z][A-Za-z0-9 ,&/-]{6,80})/gi,
  )) {
    const value = clean(match[1] ?? "", 120);
    if (value.length < 6) continue;
    targetAudiences.push({
      value,
      sourceUrl: input.url,
      confidenceScore: 0.45,
      extractionMethod: "phrase",
    });
  }

  for (const match of text.matchAll(
    /\b(?:\d+%\s+off|free trial|free consultation|from\s+[£$€]\d+|save\s+\d+%|limited[- ]time|introductory offer)[^.!?]{0,80}/gi,
  )) {
    const value = clean(match[0] ?? "", 160);
    if (value.length < 8) continue;
    offers.push({
      value,
      sourceUrl: input.url,
      confidenceScore: 0.5,
    });
  }

  for (const match of text.matchAll(
    /\b(?:use cases?|ideal for|perfect for|built for|helps)\s+([A-Za-z][A-Za-z0-9 ,&/-]{6,100})/gi,
  )) {
    const value = clean(match[0] ?? "", 160);
    if (value.length < 10) continue;
    useCases.push({
      value,
      sourceUrl: input.url,
      confidenceScore: 0.45,
      extractionMethod: "phrase",
    });
  }

  for (const match of text.matchAll(
    /\b(?:based in|located in|serving|we serve|areas? we cover)\s+([A-Z][A-Za-z0-9 ,.-]{2,80})/g,
  )) {
    const value = clean(match[1] ?? "", 120);
    if (value.length < 2) continue;
    locations.push({
      value,
      sourceUrl: input.url,
      confidenceScore: 0.5,
      extractionMethod: "phrase",
    });
  }

  // Hero-style value props: short strong lines under title-like headings.
  if (input.title) {
    const firstParagraph = text.split(/(?<=[.!?])\s+/).find((p) => p.length > 40);
    if (firstParagraph) {
      valuePropositions.push({
        value: clean(firstParagraph, 220),
        sourceUrl: input.url,
        confidenceScore: 0.5,
        extractionMethod: "lead_paragraph",
      });
    }
  }

  const mergedProducts = uniqueBy(products, (item) => item.name).slice(0, 20);
  const mergedServices = uniqueBy(services, (item) => item.name).slice(0, 20);
  const entityCount =
    mergedProducts.length +
    mergedServices.length +
    features.length +
    faqs.length +
    testimonials.length;

  return {
    products: mergedProducts,
    services: mergedServices,
    features: uniqueBy(features, (item) => item.value).slice(0, 30),
    benefits: uniqueBy(benefits, (item) => item.value).slice(0, 30),
    valuePropositions: uniqueBy(valuePropositions, (item) => item.value).slice(
      0,
      10,
    ),
    faqs: uniqueBy(faqs, (item) => item.question).slice(0, 20),
    testimonials: uniqueBy(testimonials, (item) => item.quote).slice(0, 12),
    offers: uniqueBy(offers, (item) => item.value).slice(0, 12),
    targetAudiences: uniqueBy(targetAudiences, (item) => item.value).slice(
      0,
      10,
    ),
    useCases: uniqueBy(useCases, (item) => item.value).slice(0, 12),
    locations: uniqueBy(locations, (item) => item.value).slice(0, 12),
    extractionConfidence: Math.min(0.9, 0.25 + entityCount * 0.05),
  };
}

/** Merge multi-page extractions with source attribution. */
export function mergePageExtractions(
  pages: PageStructuredExtraction[],
): PageStructuredExtraction {
  const products = uniqueBy(
    pages.flatMap((page) => page.products),
    (item) => item.name,
  ).slice(0, 30);
  const services = uniqueBy(
    pages.flatMap((page) => page.services),
    (item) => item.name,
  ).slice(0, 30);
  return {
    products,
    services,
    features: uniqueBy(
      pages.flatMap((page) => page.features),
      (item) => item.value,
    ).slice(0, 40),
    benefits: uniqueBy(
      pages.flatMap((page) => page.benefits),
      (item) => item.value,
    ).slice(0, 40),
    valuePropositions: uniqueBy(
      pages.flatMap((page) => page.valuePropositions),
      (item) => item.value,
    ).slice(0, 12),
    faqs: uniqueBy(
      pages.flatMap((page) => page.faqs),
      (item) => item.question,
    ).slice(0, 30),
    testimonials: uniqueBy(
      pages.flatMap((page) => page.testimonials),
      (item) => item.quote,
    ).slice(0, 20),
    offers: uniqueBy(
      pages.flatMap((page) => page.offers),
      (item) => item.value,
    ).slice(0, 20),
    targetAudiences: uniqueBy(
      pages.flatMap((page) => page.targetAudiences),
      (item) => item.value,
    ).slice(0, 12),
    useCases: uniqueBy(
      pages.flatMap((page) => page.useCases),
      (item) => item.value,
    ).slice(0, 16),
    locations: uniqueBy(
      pages.flatMap((page) => page.locations),
      (item) => item.value,
    ).slice(0, 12),
    extractionConfidence:
      pages.reduce((sum, page) => sum + page.extractionConfidence, 0) /
      Math.max(pages.length, 1),
  };
}

/** Propose social content opportunities from structured website evidence. */
export function proposeContentOpportunities(
  extraction: PageStructuredExtraction,
): WebsiteContentOpportunity[] {
  const opportunities: WebsiteContentOpportunity[] = [];
  for (const product of extraction.products.slice(0, 5)) {
    opportunities.push({
      title: `Spotlight: ${product.name}`,
      summary:
        product.description?.slice(0, 180) ||
        `Explain what makes ${product.name} useful for your audience.`,
      opportunityType: "PRODUCT",
      sourceUrls: product.sourceUrls,
      recommendedFormats: ["STATIC", "CAROUSEL"],
      relevanceScore: product.confidenceScore,
      evidenceConfidence: product.confidenceScore,
    });
  }
  for (const service of extraction.services.slice(0, 5)) {
    opportunities.push({
      title: `Service explainer: ${service.name}`,
      summary:
        service.description?.slice(0, 180) ||
        `Show how ${service.name} helps customers.`,
      opportunityType: "SERVICE",
      sourceUrls: service.sourceUrls,
      recommendedFormats: ["STATIC", "CAROUSEL"],
      relevanceScore: service.confidenceScore,
      evidenceConfidence: service.confidenceScore,
    });
  }
  for (const faq of extraction.faqs.slice(0, 6)) {
    opportunities.push({
      title: faq.question,
      summary: faq.answer.slice(0, 180),
      opportunityType: faq.category === "objection" ? "OBJECTION" : "FAQ",
      sourceUrls: [faq.sourceUrl],
      recommendedFormats: ["CAROUSEL", "STATIC"],
      relevanceScore: faq.confidenceScore,
      evidenceConfidence: faq.confidenceScore,
    });
  }
  for (const feature of extraction.features.slice(0, 4)) {
    opportunities.push({
      title: `Feature: ${feature.value.slice(0, 80)}`,
      summary: feature.value,
      opportunityType: "FEATURE",
      sourceUrls: [feature.sourceUrl],
      recommendedFormats: ["STATIC"],
      relevanceScore: feature.confidenceScore,
      evidenceConfidence: feature.confidenceScore,
    });
  }
  for (const offer of extraction.offers.slice(0, 3)) {
    opportunities.push({
      title: `Offer: ${offer.value.slice(0, 80)}`,
      summary: offer.value,
      opportunityType: "OFFER",
      sourceUrls: [offer.sourceUrl],
      recommendedFormats: ["STATIC"],
      relevanceScore: offer.confidenceScore * 0.8,
      evidenceConfidence: offer.confidenceScore,
    });
  }
  return opportunities
    .filter((item) => item.relevanceScore >= 0.45)
    // Cookie banners and privacy tooling are frequently rendered alongside
    // otherwise useful page copy. They are never content topics.
    .filter(
      (item) =>
        !/\b(?:cookie|cookies|privacy|gdpr|tracking)\b/i.test(
          `${item.title} ${item.summary}`,
        ),
    )
    .slice(0, 20);
}

/** Lightweight asset quality heuristic (no CV model required). */
export function scoreWebsiteAssetQuality(input: {
  url: string;
  width?: number | null;
  height?: number | null;
  inferredAssetType?: string | null;
  altText?: string | null;
}): {
  qualityScore: number;
  reject: boolean;
  reasons: string[];
} {
  const reasons: string[] = [];
  const url = input.url.toLowerCase();
  if (
    /favicon|sprite|pixel|tracking|1x1|spacer|emoji|badge|payment|visa|mastercard|paypal|cookie/.test(
      url,
    )
  ) {
    return {
      qualityScore: 0,
      reject: true,
      reasons: ["Tracking, icon, or decorative noise"],
    };
  }
  const width = input.width ?? 0;
  const height = input.height ?? 0;
  let resolutionScore = 0.5;
  if (width && height) {
    const maxSide = Math.max(width, height);
    if (maxSide < 80) {
      reasons.push("Too small");
      return { qualityScore: 0.05, reject: true, reasons };
    }
    resolutionScore = Math.min(1, maxSide / 1200);
  }
  const type = (input.inferredAssetType ?? "unknown").toLowerCase();
  const relevanceScore =
    type === "logo"
      ? 0.9
      : type === "product_photo" || type === "service_photo"
        ? 0.85
        : type === "product_screenshot"
          ? 0.8
          : type === "decorative" || type === "icon"
            ? 0.15
            : 0.45;
  if (type === "decorative" || type === "icon")
    reasons.push("Low branding value type");
  const brandingValueScore = /logo|product|service|founder|team|location/.test(
    type,
  )
    ? 0.8
    : 0.3;
  const qualityScore =
    resolutionScore * 0.25 +
    0.5 * 0.15 + // sharpness unknown → neutral
    relevanceScore * 0.25 +
    0.5 * 0.15 + // subject clarity neutral
    0.6 * 0.1 +
    brandingValueScore * 0.1;
  return {
    qualityScore,
    reject: qualityScore < 0.28,
    reasons,
  };
}
