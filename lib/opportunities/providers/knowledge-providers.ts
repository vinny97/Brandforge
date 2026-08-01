import type {
  CandidateOpportunity,
  OpportunityCandidateProvider,
  OpportunityProviderInput,
} from "../types";
import {
  categoryMatches,
  currentSeasonalProducts,
  normalizeKey,
} from "./provider-utils";

export class BrandKnowledgeOpportunityProvider implements OpportunityCandidateProvider {
  id = "brand-knowledge";

  async collect(input: OpportunityProviderInput) {
    return currentSeasonalProducts(input.knowledge, input.now).map(
      (product): CandidateOpportunity => ({
        candidateKey: `seasonal:${normalizeKey(product.productName)}`,
        brandId: input.brandId,
        sourceId: `seasonal:${product.id ?? normalizeKey(product.productName)}`,
        source: "BRAND_KNOWLEDGE",
        title: `Feature ${product.productName} this season`,
        summary:
          product.description ??
          `${product.productName} is currently available and ready to promote.`,
        category: "SEASONAL",
        confidence: 1,
        expiresAt: endOfMonthRange(input.now, product.endMonth),
        mergeKeys: [
          normalizeKey(product.productName),
          ...(product.description &&
          /outdoor|terrace|garden/i.test(product.description)
            ? ["outdoor"]
            : []),
        ],
        subjects: [normalizeKey(product.productName)],
        recommendedFormats: ["INSTAGRAM_POST", "STORY", "CAROUSEL"],
        context: {
          productName: product.productName,
          startMonth: product.startMonth,
          endMonth: product.endMonth,
          description: product.description,
        },
        audience: input.knowledge.audience.description,
        products: [product.productName],
        supports: [
          {
            type: "SEASONAL_PRODUCT",
            id: product.id,
            label: product.productName,
          },
          { type: "PRODUCT", id: product.id, label: product.productName },
        ],
        matches: {
          ...categoryMatches(input, "SEASONAL"),
          seasonalProduct: true,
        },
      }),
    );
  }
}

export class WebsiteOpportunityProvider implements OpportunityCandidateProvider {
  id = "website";

  async collect(input: OpportunityProviderInput) {
    const offerings: Array<
      Record<string, unknown> & {
        opportunityCategory: "PRODUCT" | "SERVICE";
      }
    > = [
      ...input.knowledge.products.map((item) => ({
        ...item,
        opportunityCategory: "PRODUCT" as const,
      })),
      ...input.knowledge.services.map((item) => ({
        ...item,
        opportunityCategory: "SERVICE" as const,
      })),
    ].filter((item) => {
      const offering = item as Record<string, unknown>;
      return (
        offering.provenance === "CONFIRMED" ||
        offering.provenance === "MANUAL"
      );
    });
    return offerings.slice(0, 12).map((item): CandidateOpportunity => {
      const name = String(item.name);
      const description = String(
        item.short_description ?? item.description ?? "",
      );
      const keys = [
        normalizeKey(name),
        ...(/outdoor|terrace|garden/i.test(`${name} ${description}`)
          ? ["outdoor"]
          : []),
      ];
      return {
        candidateKey: `website:${item.id ?? normalizeKey(name)}`,
        brandId: input.brandId,
        sourceId: `website:${item.id ?? normalizeKey(name)}`,
        source: "WEBSITE_INTELLIGENCE",
        title: `Put ${name} in the spotlight`,
        summary:
          description || `${name} is an approved offering worth highlighting.`,
        category: item.opportunityCategory,
        confidence: 0.85,
        expiresAt: new Date(input.now.getTime() + 30 * 86_400_000),
        mergeKeys: keys,
        subjects: [normalizeKey(name)],
        recommendedFormats:
          item.opportunityCategory === "PRODUCT"
            ? ["INSTAGRAM_POST", "CAROUSEL", "STORY", "BLOG"]
            : ["INSTAGRAM_POST", "STORY", "LINKEDIN", "FACEBOOK"],
        context: {
          offeringId: item.id,
          name,
          description,
          url: item.url,
          provenance: item.provenance,
        },
        audience: input.knowledge.audience.description,
        products: item.opportunityCategory === "PRODUCT" ? [name] : [],
        services: item.opportunityCategory === "SERVICE" ? [name] : [],
        supports: [
          {
            type: item.opportunityCategory,
            id: typeof item.id === "string" ? item.id : undefined,
            label: name,
          },
        ],
        matches: {
          ...categoryMatches(input, item.opportunityCategory),
          websiteOffering: true,
        },
      };
    });
  }
}

function endOfMonthRange(now: Date, endMonth: number) {
  let year = now.getUTCFullYear();
  if (endMonth < now.getUTCMonth() + 1) year += 1;
  return new Date(Date.UTC(year, endMonth, 1, 0, 0, 0));
}
