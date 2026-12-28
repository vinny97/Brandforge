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
  detectBusinessTypeHint,
  selectWebsitePageUrls,
  type BusinessTypeHint,
} from "../page-ranking";
import {
  firecrawlBusinessJsonFormat,
  normaliseFirecrawlBusinessExtraction,
  type FirecrawlBusinessExtraction,
} from "../firecrawl-extraction-schema";
import {
  firecrawlSpecialisedJsonFormat,
  type SpecialisedSchemaKind,
} from "../specialised-extraction-schemas";
import {
  buildSpecialisedIntelligence,
  pickSpecialisedJsonPageUrls,
  specialisedKindFromBusinessType,
  specialisedSchemaKindFor,
} from "../specialised-extraction";
import {
  extractStructuredFromPage,
  mergePageExtractions,
  proposeContentOpportunities,
  scoreWebsiteAssetQuality,
  type PageStructuredExtraction,
} from "../structured-extraction";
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
  firecrawlExtraction?: FirecrawlBusinessExtraction | null;
  specialisedJson?: { kind: SpecialisedSchemaKind; data: unknown } | null;
};

type FirecrawlDependencies = {
  fetcher?: typeof fetch;
  assertPublicUrl?: (url: string) => Promise<URL>;
};

const API_BASE = "https://api.firecrawl.dev/v2";
const supportedSocial =
  /(?:instagram\.com|facebook\.com|linkedin\.com|tiktok\.com|youtube\.com|(?:^|\.)x\.com|twitter\.com|pinterest\.(?:com|co\.uk)|google\.com\/maps)/i;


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

/**
 * Deterministic, business-type-aware same-domain page selection.
 * Keeps the historical function name for existing imports/tests.
 */
export function rankBusinessResearchLinks(
  candidates: BusinessResearchLink[],
  homepageUrl: string,
  limit: number,
  businessType: BusinessTypeHint = "general",
) {
  return selectWebsitePageUrls({
    candidates,
    homepageUrl,
    limit,
    businessType,
  });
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
      structuredExtraction: true,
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
    if (request.pageBudget > 20)
      throw new BusinessResearchError(
        "FIRECRAWL_PAGE_BUDGET_REQUIRED",
        "DEEP_SCAN page budget cannot exceed 20.",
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
    // Homepage: markdown + optional Firecrawl schema JSON (evidence layer).
    const home = await this.scrape(request.requestedUrl, {
      screenshot: includeScreenshot,
      structuredJson: true,
    });
    const canonicalUrl = home.canonicalUrl ?? home.finalUrl;
    if (!sameBusinessDomain(canonicalUrl, request.requestedUrl))
      throw new BusinessResearchError(
        "BUSINESS_DOMAIN_MISMATCH",
        "The website redirected to a different domain.",
        false,
      );
    await this.assertPublicWebsite(canonicalUrl);

    const businessType = detectBusinessTypeHint({
      text: home.markdown,
      title: home.title,
      description: home.description,
      pathHints: home.rawLinks.map((link) => link.url),
    });

    let selected = rankBusinessResearchLinks(
      home.rawLinks,
      canonicalUrl,
      request.pageBudget - 1,
      businessType,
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
          businessType,
        );
      } else {
        warnings.push("FIRECRAWL_MAP_FALLBACK_UNAVAILABLE");
      }
    }

    // Sequential scrape with early stop when new pages add little value.
    // DEEP_SCAN: up to 2 high-value pages get business-model specialised JSON.
    const specialisedKind = specialisedKindFromBusinessType(businessType);
    const specialisedSchemaKind = specialisedSchemaKindFor(specialisedKind);
    const specialisedJsonTargets = new Set(
      request.scanType === "DEEP_SCAN" && specialisedSchemaKind
        ? pickSpecialisedJsonPageUrls({
            kind: specialisedKind,
            pageUrls: selected.map((item) => item.url),
            limit: 2,
          })
        : [],
    );
    let specialisedJsonUsed = 0;
    const pages: ScrapedPage[] = [home];
    let consecutiveLowValue = 0;
    for (const candidate of selected) {
      try {
        await this.assertPublicWebsite(candidate.url);
        const useSpecialisedJson =
          specialisedSchemaKind &&
          specialisedJsonTargets.has(candidate.url) &&
          specialisedJsonUsed < 2;
        const page = await this.scrape(candidate.url, {
          screenshot: false,
          structuredJson: false,
          specialisedJsonKind: useSpecialisedJson
            ? specialisedSchemaKind
            : null,
        });
        if (useSpecialisedJson) specialisedJsonUsed += 1;
        pages.push(page);
        const extraction = extractStructuredFromPage({
          url: page.finalUrl,
          pageType: page.pageType,
          markdown: page.markdown,
          title: page.title,
        });
        const entitySignal =
          extraction.products.length +
          extraction.services.length +
          extraction.faqs.length +
          extraction.features.length;
        if (entitySignal === 0 && (page.markdown?.length ?? 0) < 400) {
          consecutiveLowValue += 1;
        } else {
          consecutiveLowValue = 0;
        }
        // Stop early on deep scans once we already have enough useful pages.
        if (
          request.scanType === "DEEP_SCAN" &&
          pages.length >= Math.min(5, request.pageBudget) &&
          consecutiveLowValue >= 2
        ) {
          warnings.push("DEEP_SCAN_EARLY_STOP_LOW_VALUE");
          break;
        }
      } catch {
        warnings.push("SECONDARY_PAGE_FAILED");
      }
    }

    const pageExtractions = pages.map((page) => {
      const fromMarkdown = extractStructuredFromPage({
        url: page.finalUrl,
        pageType: page.pageType,
        markdown: page.markdown,
        title: page.title,
      });
      return mergeFirecrawlExtractionIntoPage(
        fromMarkdown,
        page.firecrawlExtraction ?? null,
        page.finalUrl,
      );
    });
    const merged = mergePageExtractions(pageExtractions);
    const opportunities = proposeContentOpportunities(merged);
    const firecrawlFacts = toFirecrawlStructuredFacts(
      home.firecrawlExtraction ?? null,
      canonicalUrl,
    );
    const specialisedJsonByUrl: Record<
      string,
      { kind: string; data: unknown }
    > = {};
    for (const page of pages) {
      if (page.specialisedJson) {
        specialisedJsonByUrl[page.finalUrl] = page.specialisedJson;
      }
    }
    const specialisedIntelligence = buildSpecialisedIntelligence({
      businessTypeHint: businessType,
      pages,
      specialisedJsonByUrl,
      structuredExtraction: merged,
    });
    // Prefer specialised product/service entities when richer than generic lists.
    const specialisedProducts =
      specialisedIntelligence.ecommerce?.products.map((item) => ({
        name: item.name,
        description: item.description,
        sourceUrl: item.sourceUrl || item.url || canonicalUrl,
        confidenceScore: item.confidence,
      })) ?? [];
    const specialisedServices =
      specialisedIntelligence.local?.services.map((item) => ({
        name: item.name,
        description: item.description,
        sourceUrl: item.sourceUrl,
        confidenceScore: item.confidence,
      })) ?? [];

    const allImages = deduplicateWebsiteImageCandidates(
      pages.flatMap((page) => page.images),
    ).filter((image) => {
      const quality = scoreWebsiteAssetQuality({
        url: image.url,
        width: image.width,
        height: image.height,
        inferredAssetType: image.websiteContext?.inferredAssetType,
        altText: image.websiteContext?.altText,
      });
      return !quality.reject;
    });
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
      products: (specialisedProducts.length
        ? specialisedProducts
        : merged.products.map((item) => ({
            name: item.name,
            description: item.description ?? null,
            sourceUrl: item.sourceUrls[0] ?? canonicalUrl,
            confidenceScore: item.confidenceScore,
          }))
      ).slice(0, 40),
      services: (specialisedServices.length
        ? specialisedServices
        : merged.services.map((item) => ({
            name: item.name,
            description: item.description ?? null,
            sourceUrl: item.sourceUrls[0] ?? canonicalUrl,
            confidenceScore: item.confidenceScore,
          }))
      ).slice(0, 40),
      structuredExtraction: {
        features: merged.features.map((item) => ({
          value: item.value,
          sourceUrl: item.sourceUrl,
          confidenceScore: item.confidenceScore,
        })),
        benefits: merged.benefits.map((item) => ({
          value: item.value,
          sourceUrl: item.sourceUrl,
          confidenceScore: item.confidenceScore,
        })),
        faqs: merged.faqs,
        testimonials: merged.testimonials,
        offers: merged.offers,
        valuePropositions: merged.valuePropositions.map((item) => ({
          value: item.value,
          sourceUrl: item.sourceUrl,
          confidenceScore: item.confidenceScore,
        })),
        contentOpportunities: opportunities.map((item) => ({
          title: item.title,
          summary: item.summary,
          opportunityType: item.opportunityType,
          sourceUrls: item.sourceUrls,
          relevanceScore: item.relevanceScore,
        })),
        extractionConfidence: merged.extractionConfidence,
      },
      firecrawlStructuredFacts: firecrawlFacts,
      specialisedIntelligence,
      selectedPageUrls: pages.map((page) => page.finalUrl),
      businessTypeHint: businessType,
      warnings: [
        ...warnings,
        ...pages.flatMap((page) => page.warnings),
        ...(firecrawlFacts ? [] : ["FIRECRAWL_STRUCTURED_JSON_UNAVAILABLE"]),
        ...(specialisedJsonUsed > 0
          ? [`SPECIALISED_JSON_PAGES:${specialisedJsonUsed}`]
          : []),
      ],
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

  private async scrape(
    url: string,
    options: {
      screenshot: boolean;
      structuredJson: boolean;
      specialisedJsonKind?: SpecialisedSchemaKind | null;
    },
  ): Promise<ScrapedPage> {
    const baseFormats: unknown[] = [
      "markdown",
      "links",
      "images",
      "branding",
      ...(options.screenshot
        ? [
            {
              type: "screenshot",
              fullPage: false,
              quality: 60,
              viewport: { width: 1440, height: 900 },
            },
          ]
        : []),
    ];
    const formatsWithJson = [
      ...baseFormats,
      ...(options.structuredJson ? [firecrawlBusinessJsonFormat()] : []),
      ...(options.specialisedJsonKind
        ? [firecrawlSpecialisedJsonFormat(options.specialisedJsonKind)]
        : []),
    ];
    const wantsJson =
      options.structuredJson || Boolean(options.specialisedJsonKind);

    const lightweightFormats: unknown[] = ["markdown", "links", "images"];
    const looksLikeBotChallengeOrBlocked = (
      md: string,
      pageTitle?: string,
    ): boolean => {
      const trimmed = md.trim();
      if (trimmed.length < 80) return true;
      const sample = `${pageTitle ?? ""}\n${trimmed.slice(0, 1200)}`;
      if (
        trimmed.length < 1800 &&
        /(?:attention required|just a moment|cloudflare|access denied|403 forbidden|enable javascript and cookies|verify you are human|checking your browser|bot protection|incapsula|sucuri|ddos protection)/i.test(
          sample,
        )
      ) {
        return true;
      }
      return false;
    };

    let response: FirecrawlResponse;
    let usedStructuredJson = options.structuredJson;
    let usedSpecialisedJson = Boolean(options.specialisedJsonKind);
    let usedStealthProxy = false;
    try {
      response = await this.request("/scrape", {
        url,
        formats: formatsWithJson,
        onlyMainContent: true,
        onlyCleanContent: false,
        blockAds: true,
        removeBase64Images: true,
        timeout: 30_000,
      });
    } catch (error) {
      // Schema JSON, screenshot, or branding can time out on heavy sites; degrade gracefully.
      usedStructuredJson = false;
      usedSpecialisedJson = false;
      if (wantsJson) {
        try {
          response = await this.request("/scrape", {
            url,
            formats: baseFormats,
            onlyMainContent: true,
            onlyCleanContent: false,
            blockAds: true,
            removeBase64Images: true,
            timeout: 30_000,
          });
        } catch {
          try {
            response = await this.request("/scrape", {
              url,
              formats: lightweightFormats,
              onlyMainContent: true,
              onlyCleanContent: false,
              blockAds: true,
              removeBase64Images: true,
              timeout: 25_000,
            });
          } catch {
            // Bot-protected / WAF sites (e.g. Cloudflare): retry once with Firecrawl stealth proxy.
            usedStealthProxy = true;
            response = await this.request("/scrape", {
              url,
              formats: [...lightweightFormats, "branding"],
              proxy: "stealth",
              waitFor: 2500,
              onlyMainContent: true,
              onlyCleanContent: false,
              blockAds: true,
              removeBase64Images: true,
              timeout: 35_000,
            });
          }
        }
      } else if (
        error instanceof BusinessResearchError &&
        (error.code === "FIRECRAWL_TIMEOUT" ||
          error.code === "FIRECRAWL_INVALID_RESPONSE")
      ) {
        usedStealthProxy = error.code === "FIRECRAWL_INVALID_RESPONSE";
        response = await this.request("/scrape", {
          url,
          formats: lightweightFormats,
          ...(usedStealthProxy ? { proxy: "stealth", waitFor: 2500 } : {}),
          onlyMainContent: true,
          onlyCleanContent: false,
          blockAds: true,
          removeBase64Images: true,
          timeout: 30_000,
        });
      } else {
        throw error;
      }
    }
    if (!response.data)
      throw new BusinessResearchError(
        "FIRECRAWL_INVALID_RESPONSE",
        "The research service returned no page data.",
        false,
      );

    // If Firecrawl succeeded with HTTP 200 but the page is a Cloudflare/WAF challenge shell,
    // retry once with Firecrawl stealth proxy so bot-protected small-business sites still scan cleanly.
    let data = response.data;
    const initialMd = typeof data.markdown === "string" ? data.markdown : "";
    const initialMeta = this.record(data.metadata);
    const initialTitle =
      typeof initialMeta.title === "string" ? initialMeta.title : undefined;
    if (
      !usedStealthProxy &&
      looksLikeBotChallengeOrBlocked(initialMd, initialTitle)
    ) {
      try {
        const stealthResponse = await this.request("/scrape", {
          url,
          formats: [...lightweightFormats, "branding"],
          proxy: "stealth",
          waitFor: 2500,
          onlyMainContent: true,
          onlyCleanContent: false,
          blockAds: true,
          removeBase64Images: true,
          timeout: 35_000,
        });
        const stealthMd =
          typeof stealthResponse.data?.markdown === "string"
            ? stealthResponse.data.markdown
            : "";
        if (
          stealthResponse.data &&
          stealthMd.trim().length > initialMd.trim().length
        ) {
          data = stealthResponse.data;
          usedStealthProxy = true;
          usedStructuredJson = false;
          usedSpecialisedJson = false;
        }
      } catch {
        // Keep initial response if stealth retry fails
      }
    }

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
    const firecrawlExtraction = usedStructuredJson
      ? normaliseFirecrawlBusinessExtraction(data.json)
      : null;
    const specialisedJson =
      usedSpecialisedJson && options.specialisedJsonKind && data.json
        ? {
            kind: options.specialisedJsonKind,
            data: data.json,
          }
        : null;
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
        ...(usedStealthProxy ? ["FIRECRAWL_STEALTH_PROXY_USED"] : []),
        ...strings(data.warning),
        ...(options.structuredJson && !firecrawlExtraction
          ? ["FIRECRAWL_STRUCTURED_JSON_EMPTY"]
          : []),
      ],
      metadata,
      rawLinks: pageLinks,
      firecrawlExtraction,
      specialisedJson,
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
        signal: AbortSignal.timeout(45_000),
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

function mergeFirecrawlExtractionIntoPage(
  base: PageStructuredExtraction,
  extraction: FirecrawlBusinessExtraction | null,
  sourceUrl: string,
): PageStructuredExtraction {
  if (!extraction) return base;

  const products = [
    ...base.products,
    ...(extraction.products ?? []).flatMap((item) => {
      const name =
        typeof item === "string" ? item : String(item.name ?? "").trim();
      if (!name) return [];
      const description =
        typeof item === "string"
          ? undefined
          : item.description?.trim() || undefined;
      return [
        {
          name,
          description,
          features: [] as string[],
          benefits: [] as string[],
          sourceUrls: [sourceUrl],
          confidenceScore: 0.72,
        },
      ];
    }),
  ];
  const services = [
    ...base.services,
    ...(extraction.services ?? []).flatMap((item) => {
      const name =
        typeof item === "string" ? item : String(item.name ?? "").trim();
      if (!name) return [];
      const description =
        typeof item === "string"
          ? undefined
          : item.description?.trim() || undefined;
      return [
        {
          name,
          description,
          benefits: [] as string[],
          sourceUrls: [sourceUrl],
          confidenceScore: 0.72,
        },
      ];
    }),
  ];
  const features = [
    ...base.features,
    ...(extraction.features ?? []).map((value) => ({
      value,
      sourceUrl,
      confidenceScore: 0.7,
      extractionMethod: "firecrawl_json",
    })),
  ];
  const offers = [
    ...base.offers,
    ...(extraction.offers ?? []).map((value) => ({
      value,
      sourceUrl,
      confidenceScore: 0.7,
    })),
  ];
  const valuePropositions = [
    ...base.valuePropositions,
    ...(extraction.key_differentiators ?? []).map((value) => ({
      value,
      sourceUrl,
      confidenceScore: 0.68,
      extractionMethod: "firecrawl_json",
    })),
    ...(extraction.business_description_evidence ?? []).map((value) => ({
      value,
      sourceUrl,
      confidenceScore: 0.75,
      extractionMethod: "firecrawl_json",
    })),
  ];
  const testimonials = [
    ...base.testimonials,
    ...(extraction.testimonials ?? []).flatMap((item) => {
      const quote =
        typeof item === "string" ? item : String(item.quote ?? "").trim();
      if (!quote) return [];
      return [
        {
          quote,
          customerName:
            typeof item === "string" ? undefined : item.source?.trim(),
          sourceUrl,
          confidenceScore: 0.65,
          verifiedForMarketingUse: false,
        },
      ];
    }),
  ];
  const targetAudiences = [
    ...base.targetAudiences,
    ...(extraction.target_customers ?? []).map((value) => ({
      value,
      sourceUrl,
      confidenceScore: 0.65,
      extractionMethod: "firecrawl_json",
    })),
  ];
  const locations = [
    ...base.locations,
    ...(extraction.locations ?? []).map((value) => ({
      value,
      sourceUrl,
      confidenceScore: 0.7,
      extractionMethod: "firecrawl_json",
    })),
  ];

  const entityBoost =
    (extraction.products?.length ?? 0) +
    (extraction.services?.length ?? 0) +
    (extraction.features?.length ?? 0);
  return {
    products,
    services,
    features,
    benefits: base.benefits,
    valuePropositions,
    faqs: base.faqs,
    testimonials,
    offers,
    targetAudiences,
    useCases: base.useCases,
    locations,
    extractionConfidence: Math.min(
      0.95,
      Math.max(base.extractionConfidence, 0.4 + entityBoost * 0.04),
    ),
  };
}

function toFirecrawlStructuredFacts(
  extraction: FirecrawlBusinessExtraction | null,
  sourceUrl: string,
): BusinessResearchResult["firecrawlStructuredFacts"] {
  if (!extraction) return null;
  const products = (extraction.products ?? []).flatMap((item) => {
    const name =
      typeof item === "string" ? item : String(item.name ?? "").trim();
    if (!name) return [];
    return [
      {
        name,
        description:
          typeof item === "string"
            ? null
            : item.description?.trim()
              ? item.description.trim()
              : null,
      },
    ];
  });
  const services = (extraction.services ?? []).flatMap((item) => {
    const name =
      typeof item === "string" ? item : String(item.name ?? "").trim();
    if (!name) return [];
    return [
      {
        name,
        description:
          typeof item === "string"
            ? null
            : item.description?.trim()
              ? item.description.trim()
              : null,
      },
    ];
  });
  return {
    businessName: extraction.business_name
      ? extraction.business_name
          .replace(/\s*\((?:copy|draft|old|test|new\s+site|v\d+)\)\s*$/i, "")
          .replace(/\s*[-–—|]\s*(?:copy|draft|home(?:page)?)\s*$/i, "")
          .replace(/\s+/g, " ")
          .trim() || null
      : null,
    descriptionEvidence: extraction.business_description_evidence ?? [],
    products,
    services,
    features: extraction.features ?? [],
    targetCustomers: extraction.target_customers ?? [],
    businessModel: extraction.business_model ?? null,
    locations: extraction.locations ?? [],
    offers: extraction.offers ?? [],
    keyDifferentiators: extraction.key_differentiators ?? [],
    claims: extraction.claims ?? [],
    faqTopics: extraction.faq_topics ?? [],
    testimonials: (extraction.testimonials ?? []).flatMap((item) => {
      if (typeof item === "string")
        return item.trim() ? [{ quote: item.trim() }] : [];
      const quote = item.quote?.trim();
      if (!quote) return [];
      return [{ quote, source: item.source?.trim() || undefined }];
    }),
    socialProfiles: Object.fromEntries(
      Object.entries(extraction.social_profiles ?? {}).filter(
        (entry): entry is [string, string] =>
          typeof entry[1] === "string" && Boolean(entry[1]),
      ),
    ),
    brandTerms: extraction.brand_terms ?? [],
    contentTopics: extraction.content_topics ?? [],
    sourceUrl,
  };
}
