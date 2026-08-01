import "server-only";
import sharp from "sharp";
import { assertSafeWebsiteUrl } from "@/lib/websites/safe-analyzer";
import { resolveSafeScreenshotRedirects } from "./redirect-policy";
import { validateScreenshotCaptureUrl } from "./validate-url";
import type { CapturedPageScreenshot } from "./types";

type FetchLike = typeof fetch;

function firecrawlEndpoint() {
  return "https://api.firecrawl.dev/v2/scrape";
}

export async function captureApprovedPage(input: {
  url: string;
  allowedHostnames: string[];
  apiKey?: string;
  viewport?: { width: number; height: number };
  timeoutMs?: number;
  maximumBytes?: number;
  fetcher?: FetchLike;
  resolve?: (hostname: string) => Promise<Array<{ address: string }>>;
}): Promise<CapturedPageScreenshot> {
  const fetcher = input.fetcher ?? fetch;
  const timeoutMs = Math.min(
    60_000,
    Math.max(3_000, input.timeoutMs ?? 30_000),
  );
  const maximumBytes = Math.min(
    20_000_000,
    Math.max(500_000, input.maximumBytes ?? 10_000_000),
  );
  const safe = await resolveSafeScreenshotRedirects({
    url: input.url,
    allowedHostnames: input.allowedHostnames,
    timeoutMs,
    resolve: input.resolve,
    fetcher: fetcher as never,
  });
  const apiKey = input.apiKey ?? process.env.FIRECRAWL_API_KEY;
  if (!apiKey) throw new Error("Website screenshot capture is not configured.");
  const viewport = input.viewport ?? { width: 1440, height: 900 };
  const response = await fetcher(firecrawlEndpoint(), {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      url: safe.finalUrl,
      formats: [
        {
          type: "screenshot",
          fullPage: false,
          quality: 90,
          viewport,
        },
      ],
      onlyMainContent: false,
      timeout: timeoutMs,
    }),
    redirect: "error",
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok)
    throw new Error("The screenshot provider could not capture this page.");
  const payload = (await response.json()) as {
    success?: boolean;
    data?: {
      screenshot?: string;
      metadata?: { sourceURL?: string; url?: string; title?: string };
    };
  };
  const screenshotUrl = payload.data?.screenshot;
  const reportedFinalUrl =
    payload.data?.metadata?.sourceURL ??
    payload.data?.metadata?.url ??
    safe.finalUrl;
  const verifiedFinalUrl = await validateScreenshotCaptureUrl({
    url: reportedFinalUrl,
    allowedHostnames: input.allowedHostnames,
    resolve: input.resolve,
  });
  if (!payload.success || !screenshotUrl)
    throw new Error("The screenshot provider returned no image.");
  const safeScreenshotUrl = await assertSafeWebsiteUrl(screenshotUrl);
  const screenshotResponse = await fetcher(safeScreenshotUrl, {
    method: "GET",
    redirect: "error",
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!screenshotResponse.ok)
    throw new Error("The captured screenshot could not be downloaded.");
  const declaredLength = Number(
    screenshotResponse.headers.get("content-length") ?? 0,
  );
  if (declaredLength > maximumBytes)
    throw new Error("The captured screenshot is too large.");
  const bytes = Buffer.from(await screenshotResponse.arrayBuffer());
  if (!bytes.length || bytes.length > maximumBytes)
    throw new Error("The captured screenshot is empty or too large.");
  const metadata = await sharp(bytes, { failOn: "error" }).metadata();
  if (
    !metadata.width ||
    !metadata.height ||
    metadata.width > 8_000 ||
    metadata.height > 20_000 ||
    !["png", "jpeg", "webp"].includes(metadata.format ?? "")
  )
    throw new Error(
      "The captured screenshot has unsupported dimensions or format.",
    );
  return {
    bytes,
    mimeType:
      metadata.format === "jpeg"
        ? "image/jpeg"
        : metadata.format === "webp"
          ? "image/webp"
          : "image/png",
    width: metadata.width,
    height: metadata.height,
    sourceUrl: verifiedFinalUrl,
    pageTitle: payload.data?.metadata?.title,
    capturedAt: new Date().toISOString(),
  };
}
