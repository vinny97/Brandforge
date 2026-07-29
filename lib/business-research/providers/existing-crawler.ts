import "server-only";

import { SafeHtmlWebsiteAnalyzer } from "@/lib/websites/safe-analyzer";
import type {
  BusinessResearchImageCandidate,
  BusinessResearchProvider,
  BusinessResearchProviderCapabilities,
  BusinessResearchRequest,
  BusinessResearchResult,
} from "../contracts";

export class ExistingCrawlerBusinessResearchProvider
  implements BusinessResearchProvider
{
  readonly name = "LEGACY_ANALYZER" as const;

  getCapabilities(): BusinessResearchProviderCapabilities {
    return {
      scrape: true,
      map: false,
      screenshot: false,
      branding: true,
      links: false,
      images: true,
      structuredExtraction: false,
    };
  }

  async runFastScan(request: BusinessResearchRequest) {
    return this.run(request, request.pageBudget, 1);
  }

  async runDeepScan(request: BusinessResearchRequest) {
    return this.run(request, request.pageBudget, 2);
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
    const startedAt = new Date().toISOString();
    const pages = result.pages.map((page) => ({
      requestedUrl: page.url,
      finalUrl: page.url,
      title: page.title ?? undefined,
      description: page.description ?? undefined,
      markdown: page.bodyText,
      pageType: page.pageType,
      headings: page.headings,
      links: [],
      images: (Array.isArray(page.metadata.images)
        ? page.metadata.images.filter((image): image is string => typeof image === "string")
        : []).map((url) => ({
        url,
        sourceUrl: page.url,
        candidateType: "IMAGE" as const,
        confidence: "LOW" as const,
      })) satisfies BusinessResearchImageCandidate[],
      warnings: [],
    }));
    return {
      provider: this.name,
      scanType: request.scanType,
      requestedUrl: request.requestedUrl,
      canonicalUrl,
      pages,
      pagesRequested: request.pageBudget,
      pagesProcessed: pages.length,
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
      ).slice(0, 10) as BusinessResearchImageCandidate[],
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
      startedAt,
      completedAt: new Date().toISOString(),
    };
  }
}
