import "server-only";

import { BusinessResearchError } from "../errors";
import type {
  BusinessResearchAssetCandidate,
  BusinessResearchPage,
  BusinessResearchProvider,
  BusinessResearchProviderCapabilities,
  BusinessResearchRequest,
  BusinessResearchResult,
} from "../contracts";

type FirecrawlResponse = {
  success?: boolean;
  data?: Record<string, unknown>;
  error?: string;
};

type ScrapedPage = BusinessResearchPage & {
  metadata: Record<string, unknown>;
  rawLinks: string[];
  screenshot: unknown;
  warnings: string[];
};

const supportedSocial = /(?:instagram\.com|facebook\.com|linkedin\.com|tiktok\.com|youtube\.com|google\.com\/maps)/i;
const usefulPage = /(?:about|product|shop|collection|menu|service|pricing|contact|location)/i;

function strings(value: unknown) {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

function absoluteUrl(value: unknown, base: string) {
  if (typeof value !== "string") return null;
  try {
    return new URL(value, base).toString();
  } catch {
    return null;
  }
}

function pageType(url: string) {
  const path = new URL(url).pathname.toLowerCase();
  if (path === "/") return "homepage";
  if (/about/.test(path)) return "about";
  if (/(product|shop|collection|menu)/.test(path)) return "product";
  if (/(service|pricing)/.test(path)) return "service";
  if (/(contact|location)/.test(path)) return "contact";
  return "other";
}

export class FirecrawlBusinessResearchProvider
  implements BusinessResearchProvider
{
  constructor(
    private readonly apiKey: string,
    private readonly fetcher: typeof fetch = fetch,
  ) {}

  getCapabilities(): BusinessResearchProviderCapabilities {
    return {
      screenshots: true,
      structuredExtraction: true,
      pageMapping: true,
      maxFastScanPages: 5,
    };
  }

  async runFastScan(request: BusinessResearchRequest) {
    return this.scan(request, Math.min(request.maxPages, 5), true);
  }

  async runDeepScan(request: BusinessResearchRequest) {
    return this.scan(request, Math.min(request.maxPages, 25), false);
  }

  private async scan(
    request: BusinessResearchRequest,
    maxPages: number,
    includeScreenshot: boolean,
  ): Promise<BusinessResearchResult> {
    const home = await this.scrape(request.requestedUrl, includeScreenshot);
    const canonicalUrl = absoluteUrl(
      home.metadata.sourceURL ?? home.metadata.sourceUrl,
      request.requestedUrl,
    ) ?? request.requestedUrl;
    const candidates = this.selectPages(home.rawLinks, canonicalUrl, maxPages - 1);
    const pages = [
      home,
      ...(await Promise.all(candidates.map((url) => this.scrape(url, false)))),
    ];
    const allImages = pages.flatMap((page) => page.images.map((url) => ({ url, sourceUrl: page.url })));
    const logos = allImages
      .filter(({ url }) => /logo|brandmark|wordmark/i.test(url))
      .slice(0, 4)
      .map(({ url, sourceUrl }) => this.asset(url, sourceUrl, "LOGO", "MEDIUM"));
    const screenshotUrl = absoluteUrl(home.screenshot, canonicalUrl);
    return {
      provider: "FIRECRAWL",
      canonicalUrl,
      pages,
      screenshot: screenshotUrl
        ? this.asset(screenshotUrl, canonicalUrl, "SCREENSHOT", "HIGH")
        : null,
      logoCandidates: logos,
      imageCandidates: allImages
        .filter(({ url }) => !/favicon|icon|sprite|pixel|tracking/i.test(url))
        .slice(0, 10)
        .map(({ url, sourceUrl }) => this.asset(url, sourceUrl, "IMAGE", "MEDIUM")),
      faviconUrl: absoluteUrl(home.metadata.favicon, canonicalUrl),
      colours: strings(home.metadata.colours).slice(0, 8),
      fonts: strings(home.metadata.fonts).slice(0, 4),
      socialUrls: [...new Set(pages.flatMap((page) => page.rawLinks).filter((url) => supportedSocial.test(url)))].slice(0, 12),
      products: [],
      services: [],
      warnings: pages.flatMap((page) => page.warnings),
    };
  }

  private asset(
    url: string,
    sourceUrl: string,
    candidateType: BusinessResearchAssetCandidate["candidateType"],
    confidence: BusinessResearchAssetCandidate["confidence"],
  ) {
    return { url, sourceUrl, candidateType, confidence };
  }

  private selectPages(links: string[], homeUrl: string, limit: number) {
    const home = new URL(homeUrl);
    return [...new Set(links)]
      .map((link) => absoluteUrl(link, homeUrl))
      .filter((link): link is string => Boolean(link))
      .filter((link) => new URL(link).origin === home.origin && usefulPage.test(link))
      .sort((left, right) => Number(!/about/.test(left)) - Number(!/about/.test(right)))
      .slice(0, Math.max(0, limit));
  }

  private async scrape(url: string, screenshot: boolean): Promise<ScrapedPage> {
    let response: Response;
    try {
      response = await this.fetcher("https://api.firecrawl.dev/v1/scrape", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          url,
          formats: ["markdown", "links", "images", ...(screenshot ? ["screenshot"] : [])],
          onlyMainContent: true,
        }),
        signal: AbortSignal.timeout(30_000),
      });
    } catch {
      throw new BusinessResearchError("FIRECRAWL_UNAVAILABLE", "Firecrawl could not be reached.", true);
    }
    if (response.status === 401 || response.status === 403)
      throw new BusinessResearchError("FIRECRAWL_AUTH_FAILED", "Firecrawl credentials were rejected.", false);
    if (response.status === 429)
      throw new BusinessResearchError("FIRECRAWL_RATE_LIMITED", "Firecrawl rate limited the scan.", true);
    if (response.status >= 500)
      throw new BusinessResearchError("FIRECRAWL_UNAVAILABLE", "Firecrawl is temporarily unavailable.", true);
    const payload = (await response.json().catch(() => null)) as FirecrawlResponse | null;
    if (!response.ok || !payload?.data)
      throw new BusinessResearchError("BUSINESS_CONTENT_INSUFFICIENT", payload?.error || "Firecrawl returned no usable page content.", false);
    const data = payload.data;
    const metadata = (data.metadata && typeof data.metadata === "object"
      ? data.metadata
      : {}) as Record<string, unknown>;
    const sourceUrl = absoluteUrl(metadata.sourceURL ?? metadata.sourceUrl, url) ?? url;
    const links = strings(data.links).map((link) => absoluteUrl(link, sourceUrl)).filter((link): link is string => Boolean(link));
    const images = strings(data.images).map((image) => absoluteUrl(image, sourceUrl)).filter((image): image is string => Boolean(image));
    const markdown = typeof data.markdown === "string" ? data.markdown.slice(0, 30_000) : "";
    return {
      url: sourceUrl,
      title: typeof metadata.title === "string" ? metadata.title.slice(0, 300) : null,
      description: typeof metadata.description === "string" ? metadata.description.slice(0, 1_000) : null,
      pageType: pageType(sourceUrl),
      headings: [],
      text: markdown,
      links: links.map((url) => ({ url, label: null })),
      rawLinks: links,
      images,
      metadata,
      screenshot: data.screenshot,
      warnings: markdown ? [] : ["BUSINESS_CONTENT_INSUFFICIENT"],
    };
  }
}
