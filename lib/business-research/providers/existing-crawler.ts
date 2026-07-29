import "server-only";

import { SafeHtmlWebsiteAnalyzer } from "@/lib/websites/safe-analyzer";
import type {
  BusinessResearchProvider,
  BusinessResearchProviderCapabilities,
  BusinessResearchRequest,
  BusinessResearchResult,
} from "../contracts";

export class ExistingCrawlerBusinessResearchProvider
  implements BusinessResearchProvider
{
  getCapabilities(): BusinessResearchProviderCapabilities {
    return {
      screenshots: false,
      structuredExtraction: false,
      pageMapping: false,
      maxFastScanPages: 5,
    };
  }

  async runFastScan(request: BusinessResearchRequest) {
    return this.run(request, Math.min(request.maxPages, 5), 1);
  }

  async runDeepScan(request: BusinessResearchRequest) {
    return this.run(request, Math.min(request.maxPages, 25), 2);
  }

  private async run(
    request: BusinessResearchRequest,
    maximumPages: number,
    maximumDepth: number,
  ): Promise<BusinessResearchResult> {
    const result = await new SafeHtmlWebsiteAnalyzer({
      maximumPages,
      maximumDepth,
    }).analyze({
      workspaceId: request.workspaceId,
      brandId: request.brandId,
      url: request.requestedUrl,
    });
    const canonicalUrl = result.pages[0]?.url ?? request.requestedUrl;
    return {
      provider: "EXISTING_CRAWLER",
      canonicalUrl,
      pages: result.pages.map((page) => ({
        url: page.url,
        title: page.title ?? null,
        description: page.description ?? null,
        pageType: page.pageType,
        headings: page.headings,
        text: page.bodyText,
        links: [],
        images: Array.isArray(page.metadata.images)
          ? page.metadata.images.filter((image): image is string => typeof image === "string")
          : [],
      })),
      screenshot: null,
      logoCandidates: result.logoUrl
        ? [{
            url: result.logoUrl,
            sourceUrl: canonicalUrl,
            candidateType: "LOGO",
            confidence: "LOW",
          }]
        : [],
      imageCandidates: result.pages.flatMap((page) =>
        (Array.isArray(page.metadata.images) ? page.metadata.images : [])
          .filter((image): image is string => typeof image === "string")
          .map((url) => ({
            url,
            sourceUrl: page.url,
            candidateType: "IMAGE" as const,
            confidence: "LOW" as const,
          })),
      ).slice(0, 10),
      faviconUrl: null,
      colours: result.prominentColours.slice(0, 8),
      fonts: result.fonts.slice(0, 4),
      socialUrls: result.socialLinks,
      products: result.products.map((product) => ({
        ...product,
        description: product.description ?? null,
        sourceUrl: canonicalUrl,
      })),
      services: result.services.map((service) => ({
        ...service,
        description: service.description ?? null,
        sourceUrl: canonicalUrl,
      })),
      warnings: result.warnings,
    };
  }
}
