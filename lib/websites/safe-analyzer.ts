import "server-only";
import { createHash } from "node:crypto";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import * as cheerio from "cheerio";
import { WebsiteAnalysisError } from "@/lib/domain/errors";
import type {
  WebsiteAnalyzer,
  WebsiteAnalysisResult,
} from "@/lib/domain/services";
import {
  audienceCluesFromText,
  extractProminentColours,
  selectCallsToAction,
} from "@/lib/websites/profile-heuristics";
import { detectWebsiteTypography } from "@/lib/websites/font-detection";

const MAX_RESPONSE_BYTES = Number(
  process.env.WEBSITE_MAX_RESPONSE_BYTES ?? 5_000_000,
);
const MAX_REDIRECTS = Number(process.env.WEBSITE_MAX_REDIRECTS ?? 5);
const TIMEOUT_MS = Number(process.env.WEBSITE_FETCH_TIMEOUT_MS ?? 20_000);

const BROWSER_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 BrandForge/1.0",
  Accept:
    "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
  "Accept-Language": "en-GB,en;q=0.9",
  "Cache-Control": "no-cache",
};

function isPrivateIp(address: string) {
  const normalised = address.toLowerCase();
  if (
    normalised === "::1" ||
    normalised === "0:0:0:0:0:0:0:1" ||
    normalised.startsWith("fe80:") ||
    normalised.startsWith("fc") ||
    normalised.startsWith("fd")
  )
    return true;
  if (!isIP(address)) return true;
  if (address.includes(":")) return false;
  const [a, b] = address.split(".").map(Number);
  return (
    a === 10 ||
    a === 127 ||
    a === 0 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127) ||
    a >= 224
  );
}

export async function assertSafeWebsiteUrl(rawUrl: string) {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new WebsiteAnalysisError("Enter a valid website URL.");
  }
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password
  )
    throw new WebsiteAnalysisError(
      "Only public HTTP and HTTPS websites are supported.",
    );
  if (url.hostname === "localhost" || url.hostname.endsWith(".local"))
    throw new WebsiteAnalysisError(
      "Local network addresses are not supported.",
    );
  const addresses = await lookup(url.hostname, {
    all: true,
    verbatim: true,
  }).catch(() => []);
  if (
    !addresses.length ||
    addresses.some(({ address }) => isPrivateIp(address))
  )
    throw new WebsiteAnalysisError(
      "That website address is not publicly reachable.",
    );
  return url;
}

async function fetchHtml(initialUrl: string, timeoutMs = TIMEOUT_MS) {
  let url = await assertSafeWebsiteUrl(initialUrl);
  for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects += 1) {
    let response: Response | undefined;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        response = await fetch(url, {
          redirect: "manual",
          headers: BROWSER_HEADERS,
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (response.status < 500) break;
      } catch {
        if (attempt === 1)
          throw new WebsiteAnalysisError(
            "We could not reach that website. Check the address and try again.",
          );
      }
    }
    if (!response)
      throw new WebsiteAnalysisError(
        "We could not reach that website. Check the address and try again.",
      );
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location || redirects === MAX_REDIRECTS)
        throw new WebsiteAnalysisError();
      url = await assertSafeWebsiteUrl(new URL(location, url).toString());
      continue;
    }
    if (!response.ok)
      throw new WebsiteAnalysisError(
        response.status === 403 || response.status === 401
          ? "That website blocked the scan. Please retry once, or check that the website is publicly accessible."
          : "We could not read that website. Check the address and try again.",
      );
    const contentType =
      response.headers.get("content-type")?.toLowerCase() ?? "";
    if (
      !contentType.includes("text/html") &&
      !contentType.includes("application/xhtml+xml")
    )
      throw new WebsiteAnalysisError("That URL does not return a web page.");
    const declaredLength = Number(response.headers.get("content-length") ?? 0);
    if (declaredLength > MAX_RESPONSE_BYTES)
      throw new WebsiteAnalysisError(
        "That web page is too large to analyse safely.",
      );
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.byteLength > MAX_RESPONSE_BYTES)
      throw new WebsiteAnalysisError(
        "That web page is too large to analyse safely.",
      );
    return { html: new TextDecoder().decode(bytes), finalUrl: url };
  }
  throw new WebsiteAnalysisError();
}

function cleanText(value: string | undefined | null, max = 600) {
  return (
    value
      ?.replace(/\s+/g, " ")
      .replace(/[\u0000-\u001f]/g, "")
      .trim()
      .slice(0, max) || undefined
  );
}

const unique = <T>(values: T[]) => [...new Set(values)];

function classifyPage(url: string, title = "") {
  const value = `${new URL(url).pathname} ${title}`.toLowerCase();
  for (const type of [
    "about",
    "product",
    "shop",
    "collection",
    "menu",
    "service",
    "pricing",
    "testimonial",
    "review",
    "faq",
    "contact",
    "blog",
  ])
    if (value.includes(type))
      return type === "review"
        ? "testimonial"
        : ["shop", "collection", "menu"].includes(type)
          ? "product"
          : type;
  return new URL(url).pathname === "/" ? "homepage" : "other";
}

function pagePriority(url: string, label: string) {
  const value = `${new URL(url).pathname} ${label}`.toLowerCase();
  const priorities = [
    "about",
    "product",
    "shop",
    "collection",
    "service",
    "pricing",
    "testimonial",
    "review",
    "faq",
    "contact",
    "blog",
  ];
  const index = priorities.findIndex((token) => value.includes(token));
  return index < 0 ? 100 : index;
}

function safePageUrl(href: string, base: URL) {
  try {
    const candidate = new URL(href, base);
    candidate.hash = "";
    if (
      candidate.origin !== base.origin ||
      !["http:", "https:"].includes(candidate.protocol) ||
      /\.(?:jpg|jpeg|png|gif|webp|svg|pdf|zip|mp4|mp3)$/i.test(
        candidate.pathname,
      ) ||
      /(?:logout|signout|delete|remove|checkout|cart|wp-admin|login|register|privacy|terms|cookies?)/i.test(
        candidate.pathname,
      )
    )
      return null;
    for (const key of [...candidate.searchParams.keys()])
      if (/^(?:utm_|gclid|fbclid|session|token)/i.test(key))
        candidate.searchParams.delete(key);
    return candidate.toString();
  } catch {
    return null;
  }
}

export class SafeHtmlWebsiteAnalyzer implements WebsiteAnalyzer {
  constructor(
    private readonly options: {
      maximumPages?: number;
      maximumDepth?: number;
      timeoutMs?: number;
    } = {},
  ) {}

  async analyze({
    url,
  }: {
    workspaceId: string;
    brandId: string;
    url: string;
  }): Promise<WebsiteAnalysisResult> {
    const start = await assertSafeWebsiteUrl(url);
    const maximumPages = Math.max(
      1,
      Math.min(
        50,
        this.options.maximumPages ??
          Number(process.env.WEBSITE_MAX_PAGES ?? 12),
      ),
    );
    const maximumDepth = Math.max(
      0,
      Math.min(5, this.options.maximumDepth ?? 3),
    );
    const timeoutMs = Math.max(
      1_000,
      Math.min(120_000, this.options.timeoutMs ?? TIMEOUT_MS),
    );
    const queue = [
      { url: start.toString(), label: "homepage", priority: -1, depth: 0 },
    ];
    const visited = new Set<string>();
    const pages: WebsiteAnalysisResult["pages"] = [];
    const products: WebsiteAnalysisResult["products"] = [];
    const services: WebsiteAnalysisResult["services"] = [];
    const socialLinks: string[] = [];
    const colours: string[] = [];
    const fonts: string[] = [];
    let headingFont: string | undefined;
    let bodyFont: string | undefined;
    const callsToAction: string[] = [];
    const logoCandidates: string[] = [];
    const warnings: string[] = [];
    let siteName: string | undefined;
    let siteDescription: string | undefined;
    let canonicalOrigin: string | undefined;
    let canonicalBase = start;

    while (queue.length && pages.length < maximumPages) {
      queue.sort((left, right) => left.priority - right.priority);
      const candidate = queue.shift()!;
      if (visited.has(candidate.url)) continue;
      visited.add(candidate.url);

      try {
        const { html, finalUrl } = await fetchHtml(candidate.url, timeoutMs);
        if (!canonicalOrigin) {
          canonicalOrigin = finalUrl.origin;
          canonicalBase = finalUrl;
        } else if (finalUrl.origin !== canonicalOrigin) continue;
        const $ = cheerio.load(html);
        const stylesheetUrls = $("link[rel='stylesheet'][href]")
          .map((_, element) => {
            try {
              const stylesheet = new URL($(element).attr("href")!, finalUrl);
              return stylesheet.origin === finalUrl.origin
                ? stylesheet.toString()
                : null;
            } catch {
              return null;
            }
          })
          .get()
          .filter((value): value is string => Boolean(value))
          .slice(0, 8);
        const externalStyles = await Promise.all(
          stylesheetUrls.map(async (stylesheetUrl) => {
            try {
              await assertSafeWebsiteUrl(stylesheetUrl);
              const response = await fetch(stylesheetUrl, {
                redirect: "error",
                headers: { ...BROWSER_HEADERS, Accept: "text/css,*/*;q=0.1" },
                signal: AbortSignal.timeout(timeoutMs),
              });
              if (!response.ok) return "";
              const contentType =
                response.headers.get("content-type")?.toLowerCase() ?? "";
              if (!contentType.includes("text/css")) return "";
              const text = await response.text();
              return text.slice(0, 1_000_000);
            } catch {
              return "";
            }
          }),
        );
        const styleBlocks = [$("style").text(), ...externalStyles];
        const rawStyles = [
          ...styleBlocks,
          ...$("[style]")
            .map((_, element) => $(element).attr("style") ?? "")
            .get(),
        ]
          .join("\n")
          .slice(0, 1_000_000);
        const title = cleanText(
          $("meta[property='og:site_name']").attr("content") ||
            $("title").first().text(),
          160,
        );
        const description = cleanText(
          $("meta[name='description']").attr("content") ||
            $("meta[property='og:description']").attr("content") ||
            $("main p").first().text(),
          1_000,
        );
        const headings = $("h1, h2, h3")
          .map((_, element) => cleanText($(element).text(), 180))
          .get()
          .filter(Boolean)
          .slice(0, 40) as string[];
        const structuredData: unknown[] = [];
        $("script[type='application/ld+json']")
          .slice(0, 20)
          .each((_, element) => {
            try {
              structuredData.push(
                JSON.parse($(element).text().slice(0, 200_000)),
              );
            } catch {
              warnings.push(`Invalid structured data on ${finalUrl}`);
            }
          });
        const bodyText =
          cleanText($("main").text() || $("body").text(), 30_000) ?? "";
        const pageType = classifyPage(finalUrl.toString(), title);
        const contentHash = createHash("sha256")
          .update(`${title ?? ""}\n${description ?? ""}\n${bodyText}`)
          .digest("hex");

        if (!siteName) siteName = title?.replace(/\s*[|\u2013\u2014-].*$/, "");
        if (!siteDescription) siteDescription = description;

        const pageSocialLinks = $("a[href]")
          .map((_, element) => $(element).attr("href") ?? "")
          .get()
          .filter((href) =>
            /instagram\.com|facebook\.com|linkedin\.com|tiktok\.com|x\.com|twitter\.com/i.test(
              href,
            ),
          )
          .map((href) => new URL(href, finalUrl).toString());
        socialLinks.push(...pageSocialLinks);

        colours.push(...extractProminentColours(rawStyles));
        const linkedFontFamilies = $(
          "link[href*='fonts.googleapis.com'],link[href*='fonts.bunny.net']",
        )
          .map((_, element) => {
            try {
              const href = new URL($(element).attr("href") ?? "", finalUrl);
              return href.searchParams
                .getAll("family")
                .map((family) => family.split(":")[0].replace(/\+/g, " "));
            } catch {
              return [];
            }
          })
          .get()
          .flat();
        const typography = detectWebsiteTypography({
          styleBlocks,
          headingInlineStyles: $("h1[style],h2[style],h3[style]")
            .map((_, element) => $(element).attr("style") ?? "")
            .get(),
          bodyInlineStyles: $("body[style],main[style],p[style]")
            .map((_, element) => $(element).attr("style") ?? "")
            .get(),
          linkedFontFamilies,
        });
        fonts.push(...typography.fonts);
        headingFont ??= typography.headingFont;
        bodyFont ??= typography.bodyFont;
        callsToAction.push(
          ...selectCallsToAction(
            $("main a,main button,header a,header button")
              .map((_, element) => cleanText($(element).text(), 80))
              .get()
              .filter((label): label is string => Boolean(label)),
          ),
        );
        const logoSource =
          $("img[alt*='logo' i], img[class*='logo' i]").first().attr("src") ||
          $("meta[property='og:logo']").attr("content") ||
          (pageType === "homepage"
            ? $("meta[property='og:image']").attr("content")
            : undefined);
        if (logoSource)
          logoCandidates.push(new URL(logoSource, finalUrl).toString());
        const pageImages = unique(
          [
            $("meta[property='og:image']").attr("content"),
            ...$("main img[src], article img[src], img[itemprop='image'][src]")
              .map((_, element) => $(element).attr("src"))
              .get(),
          ]
            .filter((source): source is string => Boolean(source))
            .flatMap((source) => {
              try {
                return [new URL(source, finalUrl).toString()];
              } catch {
                return [];
              }
            }),
        ).slice(0, 40);

        const productNodes = structuredData.flatMap((entry) => {
          if (!entry || typeof entry !== "object") return [];
          const record = entry as Record<string, unknown>;
          const graph = Array.isArray(record["@graph"]) ? record["@graph"] : [];
          return [record, ...graph].filter(
            (node) =>
              node &&
              typeof node === "object" &&
              String((node as Record<string, unknown>)["@type"]).includes(
                "Product",
              ),
          ) as Array<Record<string, unknown>>;
        });
        for (const product of productNodes)
          if (product.name)
            products.push({
              name: String(product.name).slice(0, 200),
              description: cleanText(String(product.description ?? ""), 2_000),
            });
        if (pageType === "product" && !productNodes.length)
          for (const heading of headings.slice(0, 12))
            if (
              !/^(?:products?|shop|menu|collections?|featured|our range)$/i.test(
                heading,
              )
            )
              products.push({ name: heading, description });
        if (pageType === "service")
          for (const heading of headings.slice(0, 8))
            services.push({ name: heading, description });

        pages.push({
          url: finalUrl.toString(),
          title,
          description,
          pageType,
          headings,
          bodyText,
          contentHash,
          metadata: {
            structuredData,
            socialLinks: pageSocialLinks,
            colours: unique(colours).slice(0, 16),
            images: pageImages,
            headingFont: typography.headingFont,
            bodyFont: typography.bodyFont,
          },
        });

        if (candidate.depth >= maximumDepth) continue;
        for (const anchor of $("a[href]").toArray()) {
          const href = $(anchor).attr("href");
          if (!href) continue;
          const next = safePageUrl(href, canonicalBase);
          if (!next || visited.has(next)) continue;
          queue.push({
            url: next,
            label: cleanText($(anchor).text(), 100) ?? "",
            priority: pagePriority(next, $(anchor).text()),
            depth: candidate.depth + 1,
          });
        }
      } catch (error) {
        warnings.push(
          error instanceof Error
            ? error.message.slice(0, 300)
            : "A page could not be read.",
        );
      }
    }

    if (!pages.length)
      throw new WebsiteAnalysisError(
        warnings[0] ||
          "We could not read any pages from that website. Check the address, retry once, or continue manually.",
      );
    return {
      name: siteName,
      description: siteDescription,
      industryClues: unique(
        pages.flatMap((page) => page.headings.slice(0, 4)),
      ).slice(0, 12),
      products: unique(products.map((product) => product.name))
        .map((name) => products.find((product) => product.name === name)!)
        .slice(0, 100),
      services: unique(services.map((service) => service.name))
        .map((name) => services.find((service) => service.name === name)!)
        .slice(0, 100),
      audienceClues: audienceCluesFromText(
        pages.flatMap((page) => [
          page.description ?? "",
          ...page.headings,
          page.bodyText,
        ]),
      ),
      socialLinks: unique(socialLinks).slice(0, 20),
      logoUrl: unique(logoCandidates)[0],
      prominentColours: unique(colours).slice(0, 16),
      fonts: unique(fonts).slice(0, 12),
      headingFont,
      bodyFont,
      callsToAction: unique(callsToAction).slice(0, 30),
      contentHash: createHash("sha256")
        .update(
          pages
            .map((page) => `${page.url}:${page.contentHash}`)
            .sort()
            .join("\n"),
        )
        .digest("hex"),
      pages,
      warnings: warnings.slice(0, 20),
    };
  }
}
