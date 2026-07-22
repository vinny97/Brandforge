import "server-only";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import * as cheerio from "cheerio";
import { WebsiteAnalysisError } from "@/lib/domain/errors";
import type {
  WebsiteAnalyzer,
  WebsiteAnalysisResult,
} from "@/lib/domain/services";

const MAX_RESPONSE_BYTES = 1_500_000;
const MAX_REDIRECTS = 3;
const TIMEOUT_MS = 8_000;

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

async function fetchHtml(initialUrl: string) {
  let url = await assertSafeWebsiteUrl(initialUrl);
  for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects += 1) {
    const response = await fetch(url, {
      redirect: "manual",
      headers: {
        "User-Agent": "BrandForgeWebsiteAnalyzer/1.0",
        Accept: "text/html,application/xhtml+xml",
      },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    }).catch(() => {
      throw new WebsiteAnalysisError();
    });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location || redirects === MAX_REDIRECTS)
        throw new WebsiteAnalysisError();
      url = await assertSafeWebsiteUrl(new URL(location, url).toString());
      continue;
    }
    if (!response.ok) throw new WebsiteAnalysisError();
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

export class SafeHtmlWebsiteAnalyzer implements WebsiteAnalyzer {
  async analyze({
    url,
  }: {
    workspaceId: string;
    brandId: string;
    url: string;
  }): Promise<WebsiteAnalysisResult> {
    const { html, finalUrl } = await fetchHtml(url);
    const $ = cheerio.load(html);
    $("script, style, noscript, iframe, object, embed").remove();
    const title = cleanText(
      $("meta[property='og:site_name']").attr("content") ||
        $("title").first().text(),
      120,
    );
    const description = cleanText(
      $("meta[name='description']").attr("content") ||
        $("meta[property='og:description']").attr("content") ||
        $("main p").first().text(),
      600,
    );
    const headings = $("h1, h2, h3")
      .map((_, element) => cleanText($(element).text(), 120))
      .get()
      .filter(Boolean)
      .slice(0, 12) as string[];
    const socialLinks = $("a[href]")
      .map((_, element) => $(element).attr("href"))
      .get()
      .filter((href) =>
        /instagram|facebook|linkedin|tiktok|x\.com|twitter/.test(href),
      )
      .slice(0, 8);
    const logoSource =
      $("img[alt*='logo' i]").first().attr("src") ||
      $("meta[property='og:image']").attr("content");
    const logoUrl = logoSource
      ? new URL(logoSource, finalUrl).toString()
      : undefined;
    return {
      name: title?.replace(/\s*[|–—-].*$/, ""),
      description,
      industryClues: headings.slice(0, 4),
      products: [],
      services: headings.slice(0, 6).map((name) => ({ name })),
      audienceClues: [],
      socialLinks,
      logoUrl,
      prominentColours: [],
    };
  }
}
