import "server-only";

import { assertSafeWebsiteUrl } from "@/lib/websites/safe-analyzer";
import { BusinessResearchError } from "../errors";
import {
  assertBusinessResearchRequest,
  type BusinessResearchAssetCandidate,
  type BusinessResearchBrandingCandidate,
  type BusinessResearchImageCandidate,
  type BusinessResearchLink,
  type BusinessResearchPageResult,
  type BusinessResearchProvider,
  type BusinessResearchProviderCapabilities,
  type BusinessResearchRequest,
  type BusinessResearchResult,
} from "../contracts";
import {
  buildWebsiteAssetContext,
  deduplicateWebsiteImageCandidates,
  extractMarkdownImageContexts,
} from "../website-asset-discovery";

type FirecrawlResponse = {
  success?: boolean;
  data?: Record<string, unknown>;
  links?: unknown;
  error?: string;
};

type ScrapedPage = BusinessResearchPageResult & {
  metadata: Record<string, unknown>;
  rawLinks: BusinessResearchLink[];
};

type FirecrawlDependencies = {
  fetcher?: typeof fetch;
  assertPublicUrl?: (url: string) => Promise<URL>;
};

const API_BASE = "https://api.firecrawl.dev/v2";
const supportedSocial =
  /(?:instagram\.com|facebook\.com|linkedin\.com|tiktok\.com|youtube\.com|google\.com\/maps)/i;
const positivePath =
  /(?:about|our-story|products?|shop|collections?|services?|menu|pricing|plans?|contact|locations?|booking|book|solutions?|features?)/i;
const negativePath =
  /(?:account|login|sign-in|cart|basket|checkout|privacy|terms|cookies?|legal|refund|returns?|search|tag|author|archive|page\/\d+|wp-admin|feed)/i;

function absoluteUrl(value: unknown, base: string) {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value, base);
    url.hash = "";
    return url.toString();
  } catch {
    return null;
  }
}

function strings(value: unknown) {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

function links(value: unknown, base: string): BusinessResearchLink[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (typeof item === "string") {
      const url = absoluteUrl(item, base);
      return url ? [{ url, label: null }] : [];
    }
    if (!item || typeof item !== "object") return [];
    const record = item as Record<string, unknown>;
    const url = absoluteUrl(record.url, base);
    return url
      ? [{ url, label: typeof record.title === "string" ? record.title : null }]
      : [];
  });
}

function pageType(url: string) {
  const path = new URL(url).pathname.toLowerCase();
  if (path === "/") return "homepage";
  if (/about|our-story/.test(path)) return "about";
  if (/(product|shop|collection|menu)/.test(path)) return "product";
  if (/(service|pricing|plan|solution|feature)/.test(path)) return "service";
  if (/(contact|location|booking|book)/.test(path)) return "contact";
  return "other";
}

function businessDomain(url: string) {
  return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
}

function sameBusinessDomain(left: string, right: string) {
  try {
    return businessDomain(left) === businessDomain(right);
  } catch {
    return false;
  }
}

/** Deterministic, same-domain selection for the bounded FAST_SCAN. */
export function rankBusinessResearchLinks(
  candidates: BusinessResearchLink[],
  homepageUrl: string,
  limit: number,
) {
  const seen = new Set<string>();
  return candidates
    .flatMap((candidate) => {
      const url = absoluteUrl(candidate.url, homepageUrl);
      if (!url || !sameBusinessDomain(url, homepageUrl)) return [];
      const parsed = new URL(url);
      if (
        !/^https?:$/.test(parsed.protocol) ||
        negativePath.test(`${parsed.pathname} ${candidate.label ?? ""}`)
      )
        return [];
      for (const key of [...parsed.searchParams.keys()]) {
        if (/^(?:utm_|gclid|fbclid|session|token)/i.test(key))
          parsed.searchParams.delete(key);
      }
      const normalized = parsed.toString();
      if (normalized === homepageUrl || seen.has(normalized)) return [];
      seen.add(normalized);
      const value = `${parsed.pathname} ${candidate.label ?? ""}`;
      const score = positivePath.test(value) ? 0 : 100;
      return [{ url: normalized, label: candidate.label ?? null, score }];
    })
    .sort(
      (left, right) =>
        left.score - right.score || left.url.localeCompare(right.url),
    )
    .slice(0, Math.max(0, limit))
    .map(({ url, label }) => ({ url, label }));
}

export class FirecrawlBusinessResearchProvider implements BusinessResearchProvider {
  readonly name = "FIRECRAWL" as const;
  private readonly fetcher: typeof fetch;
  private readonly assertPublicUrl: (url: string) => Promise<URL>;

  constructor(
    private readonly apiKey: string,
    dependencies: FirecrawlDependencies = {},
  ) {
    this.fetcher = dependencies.fetcher ?? fetch;
    this.assertPublicUrl = dependencies.assertPublicUrl ?? assertSafeWebsiteUrl;
  }

  getCapabilities(): BusinessResearchProviderCapabilities {
    return {
      scrape: true,
      map: true,
      screenshot: true,
      branding: true,
      links: true,
      images: true,
      structuredExtraction: false,
    };
  }

  async runFastScan(request: BusinessResearchRequest) {
    if (
      !Number.isInteger(request.pageBudget) ||
      request.pageBudget < 1 ||
      request.pageBudget > 6
    )
      throw new BusinessResearchError(
        "FIRECRAWL_PAGE_BUDGET_REQUIRED",
        "FAST_SCAN requires a page budget between 1 and 6.",
        false,
      );
    assertBusinessResearchRequest(request);
    if (request.scanType !== "FAST_SCAN")
      throw new BusinessResearchError(
        "BUSINESS_SCAN_STATE_UNKNOWN",
        "Invalid FAST_SCAN request.",
        false,
      );
    return this.scan(request, true);
  }

  async runDeepScan(
    request: BusinessResearchRequest,
  ): Promise<BusinessResearchResult> {
    assertBusinessResearchRequest(request);
    if (request.scanType !== "DEEP_SCAN")
      throw new BusinessResearchError(
        "BUSINESS_SCAN_STATE_UNKNOWN",
        "Invalid DEEP_SCAN request.",
        false,
      );
    return this.scan(request, false);
  }

  private async scan(
    request: BusinessResearchRequest,
    includeScreenshot: boolean,
  ): Promise<BusinessResearchResult> {
    const startedAt = new Date().toISOString();
    await this.assertPublicWebsite(request.requestedUrl);
    const home = await this.scrape(request.requestedUrl, includeScreenshot);
    const canonicalUrl = home.canonicalUrl ?? home.finalUrl;
    if (!sameBusinessDomain(canonicalUrl, request.requestedUrl))
      throw new BusinessResearchError(
        "BUSINESS_DOMAIN_MISMATCH",
        "The website redirected to a different domain.",
        false,
      );
    await this.assertPublicWebsite(canonicalUrl);

    let selected = rankBusinessResearchLinks(
      home.rawLinks,
      canonicalUrl,
      request.pageBudget - 1,
    );
    const warnings = [...home.warnings];
    if (selected.length < Math.min(2, request.pageBudget - 1)) {
      const mapped = await this.map(canonicalUrl, request.pageBudget * 2).catch(
        () => [],
      );
      if (mapped.length) {
        selected = rankBusinessResearchLinks(
          [...home.rawLinks, ...mapped],
          canonicalUrl,
          request.pageBudget - 1,
        );
      } else {
        warnings.push("FIRECRAWL_MAP_FALLBACK_UNAVAILABLE");
      }
    }

    const settled = await Promise.allSettled(
      selected.map(async (candidate) => {
        await this.assertPublicWebsite(candidate.url);
        return this.scrape(candidate.url, false);
      }),
    );
    const pages = [
      home,
      ...settled.flatMap((result) =>
        result.status === "fulfilled" ? [result.value] : [],
      ),
    ];
    if (settled.some((result) => result.status === "rejected"))
      warnings.push("SECONDARY_PAGE_FAILED");

    const allImages = deduplicateWebsiteImageCandidates(
      pages.flatMap((page) => page.images),
    );
    const branding = home.branding;
    const logoCandidates = [
      ...(branding?.logoCandidates ?? []),
      ...allImages.filter((image) =>
        /logo|brandmark|wordmark/i.test(image.url),
      ),
    ]
      .filter(
        (candidate, index, values) =>
          values.findIndex((item) => item.url === candidate.url) === index,
      )
      .slice(0, 4)
      .map((candidate) => ({ ...candidate, candidateType: "LOGO" as const }));
    const screenshotUrl = home.screenshot?.url;

    return {
      provider: this.name,
      scanType: request.scanType,
      requestedUrl: request.requestedUrl,
      canonicalUrl,
      pages,
      pagesRequested: request.pageBudget,
      pagesProcessed: pages.length,
      screenshot: screenshotUrl
        ? this.asset(screenshotUrl, canonicalUrl, "SCREENSHOT", "HIGH")
        : null,
      logoCandidates,
      imageCandidates: allImages
        .filter(({ url }) => !/favicon|icon|sprite|pixel|tracking/i.test(url))
        .filter(({ url }) => !logoCandidates.some((logo) => logo.url === url))
        .slice(0, 30),
      faviconUrl: branding?.faviconUrl ?? null,
      colours: branding?.colours ?? [],
      fonts: branding?.fonts ?? [],
      socialUrls: [
        ...new Set(
          pages
            .flatMap((page) => page.rawLinks)
            .map((link) => link.url)
            .filter((url) => supportedSocial.test(url)),
        ),
      ].slice(0, 12),
      products: [],
      services: [],
      warnings: [...warnings, ...pages.flatMap((page) => page.warnings)],
      startedAt,
      completedAt: new Date().toISOString(),
    };
  }

  private asset(
    url: string,
    sourceUrl: string,
    candidateType: BusinessResearchAssetCandidate["candidateType"],
    confidence: BusinessResearchAssetCandidate["confidence"],
  ): BusinessResearchAssetCandidate {
    return { url, sourceUrl, candidateType, confidence };
  }

  private async scrape(url: string, screenshot: boolean): Promise<ScrapedPage> {
    const response = await this.request("/scrape", {
      url,
      formats: [
        "markdown",
        "links",
        "images",
        "branding",
        ...(screenshot
          ? [
              {
                type: "screenshot",
                fullPage: false,
                quality: 60,
                viewport: { width: 1440, height: 900 },
              },
            ]
          : []),
      ],
      onlyMainContent: true,
      onlyCleanContent: false,
      blockAds: true,
      removeBase64Images: true,
      timeout: 30_000,
    });
    if (!response.data)
      throw new BusinessResearchError(
        "FIRECRAWL_INVALID_RESPONSE",
        "The research service returned no page data.",
        false,
      );
    const data = response.data;
    const metadata = this.record(data.metadata);
    const finalUrl =
      absoluteUrl(
        metadata.sourceURL ?? metadata.sourceUrl ?? metadata.url,
        url,
      ) ?? url;
    const markdown =
      typeof data.markdown === "string" ? data.markdown.slice(0, 30_000) : "";
    const pageLinks = links(data.links, finalUrl);
    const markdownContexts = extractMarkdownImageContexts(markdown, finalUrl);
    const images = strings(data.images)
      .map((image) => absoluteUrl(image, finalUrl))
      .filter((image): image is string => Boolean(image))
      .slice(0, 20)
      .map(
        (image) =>
          ({
            url: image,
            sourceUrl: finalUrl,
            candidateType: "IMAGE" as const,
            confidence: "MEDIUM" as const,
            websiteContext: buildWebsiteAssetContext({
              imageUrl: image,
              pageUrl: finalUrl,
              pageTitle:
                typeof metadata.title === "string" ? metadata.title : undefined,
              pageDescription:
                typeof metadata.description === "string"
                  ? metadata.description
                  : undefined,
              pageType: pageType(finalUrl),
              markdownContext: markdownContexts.get(image),
            }),
          }) satisfies BusinessResearchImageCandidate,
      );
    const branding = this.branding(data.branding, finalUrl);
    const screenshotUrl = absoluteUrl(data.screenshot, finalUrl);
    return {
      requestedUrl: url,
      finalUrl,
      canonicalUrl: finalUrl,
      title:
        typeof metadata.title === "string"
          ? metadata.title.slice(0, 300)
          : undefined,
      description:
        typeof metadata.description === "string"
          ? metadata.description.slice(0, 1_000)
          : undefined,
      markdown,
      pageType: pageType(finalUrl),
      headings: [],
      links: pageLinks,
      images,
      screenshot: screenshotUrl
        ? { url: screenshotUrl, sourceUrl: finalUrl }
        : undefined,
      branding,
      warnings: [
        ...(markdown ? [] : ["BUSINESS_CONTENT_INSUFFICIENT"]),
        ...strings(data.warning),
      ],
      metadata,
      rawLinks: pageLinks,
    };
  }

  private async map(homepageUrl: string, limit: number) {
    const response = await this.request("/map", {
      url: homepageUrl,
      sitemap: "skip",
      includeSubdomains: false,
      ignoreQueryParameters: true,
      limit: Math.min(12, Math.max(1, limit)),
      timeout: 30_000,
    });
    return links(response.links, homepageUrl);
  }

  private async request(path: string, body: Record<string, unknown>) {
    let response: Response;
    try {
      response = await this.fetcher(`${API_BASE}${path}`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(35_000),
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === "TimeoutError")
        throw new BusinessResearchError(
          "FIRECRAWL_TIMEOUT",
          "The website scan timed out.",
          true,
        );
      throw new BusinessResearchError(
        "FIRECRAWL_UNAVAILABLE",
        "The research service is unavailable.",
        true,
      );
    }
    if (response.status === 401 || response.status === 403)
      throw new BusinessResearchError(
        "FIRECRAWL_AUTH_FAILED",
        "Research credentials were rejected.",
        false,
      );
    if (response.status === 402)
      throw new BusinessResearchError(
        "FIRECRAWL_QUOTA_EXCEEDED",
        "Research quota is unavailable.",
        true,
      );
    if (response.status === 429)
      throw new BusinessResearchError(
        "FIRECRAWL_RATE_LIMITED",
        "Research is temporarily rate limited.",
        true,
      );
    if (response.status >= 500)
      throw new BusinessResearchError(
        "FIRECRAWL_UNAVAILABLE",
        "The research service is unavailable.",
        true,
      );
    const payload = (await response
      .json()
      .catch(() => null)) as FirecrawlResponse | null;
    if (!response.ok || !payload?.success)
      throw new BusinessResearchError(
        "FIRECRAWL_INVALID_RESPONSE",
        "The research service returned an unusable response.",
        false,
      );
    return payload;
  }

  private record(value: unknown) {
    return value && typeof value === "object"
      ? (value as Record<string, unknown>)
      : {};
  }

  private async assertPublicWebsite(url: string) {
    try {
      return await this.assertPublicUrl(url);
    } catch {
      throw new BusinessResearchError(
        "BUSINESS_SITE_BLOCKED",
        "That website cannot be safely scanned.",
        false,
      );
    }
  }

  private branding(
    value: unknown,
    sourceUrl: string,
  ): BusinessResearchBrandingCandidate | undefined {
    const record = this.record(value);
    if (!Object.keys(record).length) return undefined;
    const images = this.record(record.images);
    const logoUrl = absoluteUrl(images.logo ?? record.logo, sourceUrl);
    const faviconUrl = absoluteUrl(images.favicon ?? record.favicon, sourceUrl);
    const colours = [
      ...strings(record.colours),
      ...strings(record.colors),
      ...strings(this.record(record.colors).primary),
    ]
      .filter((colour) => /^#[0-9a-f]{6}$/i.test(colour))
      .slice(0, 8);
    const fonts = [
      ...strings(record.fonts),
      ...strings(this.record(record.typography).fonts),
    ].slice(0, 4);
    return {
      logoCandidates: logoUrl
        ? [this.asset(logoUrl, sourceUrl, "LOGO", "HIGH")]
        : [],
      faviconUrl,
      colours,
      fonts,
    };
  }
}
