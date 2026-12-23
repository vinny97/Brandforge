import "server-only";

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import {
  buildStaticAdHtml,
  type StaticAdHtmlInput,
} from "@/lib/studio/static-ad-html";

let cachedFontDataUri: string | null = null;

function getEmbeddedTikTokFontDataUri(): string | null {
  if (cachedFontDataUri) return cachedFontDataUri;
  const fontPath = path.join(process.cwd(), "public", "fonts", "TikTokSans.ttf");
  if (!existsSync(fontPath)) return null;
  const base64 = readFileSync(fontPath).toString("base64");
  cachedFontDataUri = `data:font/ttf;base64,${base64}`;
  return cachedFontDataUri;
}

function resolveLocalPublicImageToDataUri(src: string | null | undefined): string | null {
  if (!src) return null;
  if (src.startsWith("data:") || src.startsWith("http://") || src.startsWith("https://")) {
    return src;
  }
  const cleanRel = src.replace(/^\/+/, "");
  const fullPath = path.join(process.cwd(), "public", cleanRel);
  if (!existsSync(fullPath)) return src;
  const ext = path.extname(fullPath).toLowerCase();
  const mime =
    ext === ".png"
      ? "image/png"
      : ext === ".webp"
        ? "image/webp"
        : "image/jpeg";
  return `data:${mime};base64,${readFileSync(fullPath).toString("base64")}`;
}

function findFallbackChromeExecutable(): string | undefined {
  const candidates = [
    process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ];
  for (const candidate of candidates) {
    if (candidate && existsSync(candidate)) return candidate;
  }
  return undefined;
}

export type PlaywrightAdRenderResult = {
  bytes: Buffer;
  mimeType: "image/png";
  width: number;
  height: number;
  engine: "playwright-html";
  latencyMs: number;
};

/**
 * Renders any BrandForge Studio Static Ad layout into a crisp 1080x1350 (4:5)
 * or 1080x1920 (9:16) PNG using Playwright Chromium HTML/CSS at $0 external API cost.
 */
export async function renderStaticAdWithPlaywright(
  input: StaticAdHtmlInput,
): Promise<PlaywrightAdRenderResult> {
  const startedAt = Date.now();
  const width = 1080;
  const height = input.aspectRatio === "9:16" ? 1920 : 1350;

  const html = buildStaticAdHtml({
    ...input,
    photoDataUri: resolveLocalPublicImageToDataUri(input.photoDataUri),
    tiktokFontUrl: input.tiktokFontUrl || getEmbeddedTikTokFontDataUri(),
  });

  let browser: Awaited<ReturnType<typeof chromium.launch>> | null = null;
  try {
    try {
      browser = await chromium.launch({
        headless: true,
        args: [
          "--no-sandbox",
          "--disable-setuid-sandbox",
          "--disable-dev-shm-usage",
          "--font-render-hinting=none",
        ],
      });
    } catch {
      const executablePath = findFallbackChromeExecutable();
      if (!executablePath) {
        throw new Error(
          "Playwright Chromium could not launch and no local Chrome binary was found.",
        );
      }
      browser = await chromium.launch({
        headless: true,
        executablePath,
        args: [
          "--no-sandbox",
          "--disable-setuid-sandbox",
          "--disable-dev-shm-usage",
          "--font-render-hinting=none",
        ],
      });
    }

    const page = await browser.newPage({
      viewport: { width, height },
      deviceScaleFactor: 1,
    });
    await page.setContent(html, { waitUntil: "networkidle", timeout: 20_000 });
    await page.evaluate(async () => {
      if (document.fonts && document.fonts.ready) {
        await document.fonts.ready;
      }
    });

    const bytes = await page.screenshot({
      type: "png",
      clip: { x: 0, y: 0, width, height },
    });

    return {
      bytes: Buffer.from(bytes),
      mimeType: "image/png",
      width,
      height,
      engine: "playwright-html",
      latencyMs: Date.now() - startedAt,
    };
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
  }
}
