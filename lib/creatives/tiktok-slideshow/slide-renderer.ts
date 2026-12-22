import "server-only";

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import sharp, { type OverlayOptions } from "sharp";
import { chromium } from "playwright";

import { buildTikTokSlideHtml } from "./html-slide-templates";
import type { TikTokSlideRole, TikTokSlideshowVisualMode } from "./types";

const WIDTH = 1080;
const HEIGHT = 1920;

let cachedTikTokFontDataUri: string | null | undefined;
function getTikTokFontDataUri(): string | null {
  if (cachedTikTokFontDataUri !== undefined) return cachedTikTokFontDataUri;
  try {
    const fontPath = path.join(process.cwd(), "public/fonts/TikTokSans.ttf");
    if (existsSync(fontPath)) {
      cachedTikTokFontDataUri = `data:font/ttf;base64,${readFileSync(fontPath).toString("base64")}`;
      return cachedTikTokFontDataUri;
    }
  } catch {
    // Fall back to system/Google font stack
  }
  cachedTikTokFontDataUri = null;
  return null;
}

const LOCAL_MAC_CHROME =
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

export type RenderTikTokSlideshowSlideInput = {
  visualMode: TikTokSlideshowVisualMode;
  role: TikTokSlideRole;
  slideNumber: number;
  totalSlides: number;
  kicker?: string | null;
  headline: string;
  supportingCopy?: string | null;
  callToAction?: string | null;
  textPosition: "top" | "middle" | "bottom";
  brandName: string;
  colors: {
    primary: string;
    accent: string;
    dark: string;
    light: string;
  };
  sourceImage?: Buffer | null;
  logo?: Buffer | null;
  /** Optional override for tests or environments without headless Chromium. */
  preferSharpFallback?: boolean;
};

export type RenderedTikTokSlide = {
  bytes: Uint8Array;
  mimeType: "image/png";
  width: number;
  height: number;
  engine: "html-playwright" | "sharp-svg";
};

function bufferToDataUri(buffer?: Buffer | null): string | null {
  if (!buffer || buffer.byteLength === 0) return null;
  const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8;
  const isWebp =
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP";
  const mime = isJpeg ? "image/jpeg" : isWebp ? "image/webp" : "image/png";
  return `data:${mime};base64,${buffer.toString("base64")}`;
}

function resolveChromeExecutablePath(): string | undefined {
  if (process.env.HTML_RENDERER_CHROME_PATH) {
    return process.env.HTML_RENDERER_CHROME_PATH;
  }
  if (process.platform === "darwin" && existsSync(LOCAL_MAC_CHROME)) {
    return LOCAL_MAC_CHROME;
  }
  return undefined;
}

async function renderViaPlaywrightHtml(
  inputs: RenderTikTokSlideshowSlideInput[],
): Promise<RenderedTikTokSlide[] | null> {
  if (process.env.TIKTOK_SLIDESHOW_DISABLE_HTML_RENDERER === "true") {
    return null;
  }
  const executablePath = resolveChromeExecutablePath();
  let browser: Awaited<ReturnType<typeof chromium.launch>> | null = null;
  try {
    browser = await chromium.launch({
      headless: true,
      ...(executablePath ? { executablePath } : {}),
    });
    const page = await browser.newPage({
      viewport: { width: WIDTH, height: HEIGHT },
      deviceScaleFactor: 1,
    });
    const results: RenderedTikTokSlide[] = [];
    for (const input of inputs) {
      const html = buildTikTokSlideHtml({
        visualMode: input.visualMode,
        role: input.role,
        slideNumber: input.slideNumber,
        totalSlides: input.totalSlides,
        kicker: input.kicker,
        headline: input.headline,
        supportingCopy: input.supportingCopy,
        callToAction: input.callToAction,
        textPosition: input.textPosition,
        brandName: input.brandName,
        colors: input.colors,
        photoDataUri: bufferToDataUri(input.sourceImage),
        logoDataUri: bufferToDataUri(input.logo),
        tiktokFontUrl: getTikTokFontDataUri(),
      });
      await page.setContent(html, { waitUntil: "load", timeout: 15_000 });
      await page.evaluate(async () => {
        await Promise.all(
          [...document.images].map((img) => img.decode().catch(() => undefined)),
        );
        await Promise.race([
          document.fonts.ready,
          new Promise((resolve) => setTimeout(resolve, 2000)),
        ]);
      });
      const pngBuffer = await page.screenshot({ type: "png" });
      results.push({
        bytes: new Uint8Array(pngBuffer),
        mimeType: "image/png",
        width: WIDTH,
        height: HEIGHT,
        engine: "html-playwright",
      });
    }
    return results;
  } catch {
    return null;
  } finally {
    await browser?.close().catch(() => undefined);
  }
}

function escapeXml(value: string): string {
  return value.replace(
    /[<>&'"]/g,
    (char) =>
      ({
        "<": "&lt;",
        ">": "&gt;",
        "&": "&amp;",
        "'": "&apos;",
        '"': "&quot;",
      })[char]!,
  );
}

function safeHex(value: string | null | undefined, fallback: string): string {
  const trimmed = (value ?? "").trim();
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(trimmed)
    ? trimmed
    : fallback;
}

function wrapLines(
  text: string,
  maxCharsPerLine: number,
  maxLines: number,
): string[] {
  const words = text.trim().replace(/\s+/g, " ").split(" ").filter(Boolean);
  if (!words.length) return [];
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxCharsPerLine) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  const joined = lines.join(" ");
  if (words.join(" ").length > joined.length && lines.length > 0) {
    lines[lines.length - 1] =
      `${lines[lines.length - 1].replace(/[.…]+$/, "")}…`;
  }
  return lines;
}

function svgText(input: {
  lines: string[];
  x: number;
  y: number;
  fontSize: number;
  lineHeight: number;
  fill: string;
  weight?: number;
  anchor?: "start" | "middle" | "end";
  letterSpacing?: number;
}): string {
  const anchor = input.anchor ?? "start";
  const weight = input.weight ?? 700;
  const spacingAttr =
    input.letterSpacing !== undefined
      ? ` letter-spacing="${input.letterSpacing}"`
      : "";
  return `<text x="${input.x}" y="${input.y}" fill="${input.fill}" font-family="Inter, -apple-system, BlinkMacSystemFont, Helvetica Neue, Arial, sans-serif" font-size="${input.fontSize}" font-weight="${weight}" text-anchor="${anchor}"${spacingAttr}>${input.lines
    .map(
      (line, idx) =>
        `<tspan x="${input.x}" dy="${idx === 0 ? 0 : input.lineHeight}">${escapeXml(line)}</tspan>`,
    )
    .join("")}</text>`;
}

function progressBarSvg(input: {
  slideNumber: number;
  totalSlides: number;
  y: number;
  activeColor: string;
  trackColor: string;
}): string {
  const padX = 72;
  const gap = 14;
  const totalWidth = WIDTH - padX * 2;
  const segWidth =
    (totalWidth - gap * Math.max(0, input.totalSlides - 1)) /
    Math.max(1, input.totalSlides);
  return Array.from({ length: input.totalSlides }, (_, idx) => {
    const x = Math.round(padX + idx * (segWidth + gap));
    const fill =
      idx < input.slideNumber ? input.activeColor : input.trackColor;
    return `<rect x="${x}" y="${input.y}" width="${Math.round(segWidth)}" height="8" rx="4" fill="${fill}" />`;
  }).join("");
}

function roundedMaskSvg(w: number, h: number, r: number): Buffer {
  return Buffer.from(
    `<svg width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg"><rect x="0" y="0" width="${w}" height="${h}" rx="${r}" ry="${r}" fill="#fff"/></svg>`,
  );
}

async function prepareRoundedPhoto(
  source: Buffer,
  width: number,
  height: number,
  radius: number,
): Promise<Buffer> {
  const resized = await sharp(source)
    .resize(width, height, { fit: "cover", position: "center" })
    .ensureAlpha()
    .toBuffer();
  return sharp(resized)
    .composite([{ input: roundedMaskSvg(width, height, radius), blend: "dest-in" }])
    .png()
    .toBuffer();
}

async function prepareLogoOverlay(
  logo: Buffer,
  maxWidth: number,
  maxHeight: number,
): Promise<{ buffer: Buffer; width: number; height: number } | null> {
  try {
    const buffer = await sharp(logo)
      .resize(maxWidth, maxHeight, { fit: "inside", withoutEnlargement: true })
      .png()
      .toBuffer();
    const meta = await sharp(buffer).metadata();
    return {
      buffer,
      width: meta.width ?? maxWidth,
      height: meta.height ?? maxHeight,
    };
  } catch {
    return null;
  }
}

async function renderViaSharpSvg(
  input: RenderTikTokSlideshowSlideInput,
): Promise<RenderedTikTokSlide> {
  const primary = safeHex(input.colors.primary, "#18181B");
  const accent = safeHex(input.colors.accent, "#EA5837");
  const dark = safeHex(input.colors.dark, "#141318");
  const light = safeHex(input.colors.light, "#FAF8F5");

  const kicker = (input.kicker ?? "").trim().toUpperCase();
  const isLast = input.slideNumber >= input.totalSlides || input.role === "cta";
  const ctaText = (input.callToAction ?? "").trim();
  const supporting = (input.supportingCopy ?? "").trim();

  // Map Canva-style modes to their closest Sharp/SVG structural fallback.
  const photoFullBleedModes: TikTokSlideshowVisualMode[] = [
    "native_tiktok",
    "tiktok_white_box",
    "magazine_cover",
  ];
  const darkCardModes: TikTokSlideshowVisualMode[] = [
    "bold_contrast",
    "split_before_after",
    "bold_stat_card",
  ];
  const framedModes: TikTokSlideshowVisualMode[] = [
    "product_showcase",
    "polaroid_scrapbook",
  ];

  if (photoFullBleedModes.includes(input.visualMode)) {
    const isWhiteBox = input.visualMode === "tiktok_white_box";
    const base = input.sourceImage
      ? await sharp(input.sourceImage)
          .resize(WIDTH, HEIGHT, { fit: "cover", position: "center" })
          .png()
          .toBuffer()
      : await sharp({
          create: { width: WIDTH, height: HEIGHT, channels: 4, background: dark },
        })
          .png()
          .toBuffer();

    const headlineLines = wrapLines(input.headline, 21, 4);
    const supportLines = supporting ? wrapLines(supporting, 34, 2) : [];
    const fontSize = input.role === "hook" ? 70 : 60;
    const lineHeight = Math.round(fontSize * 1.24);
    const cardPaddingY = 42;
    const cardHeight =
      cardPaddingY * 2 +
      headlineLines.length * lineHeight +
      (kicker ? 54 : 0) +
      (supportLines.length ? supportLines.length * 42 + 24 : 0);
    const cardY =
      input.textPosition === "top"
        ? 300
        : input.textPosition === "bottom"
          ? HEIGHT - cardHeight - 360
          : Math.round((HEIGHT - cardHeight) / 2 - 40);
    const textStartY = cardY + cardPaddingY + (kicker ? 66 : 10) + fontSize * 0.8;

    const boxFill = isWhiteBox ? "#FFFFFF" : "rgba(18,16,22,0.8)";
    const textFill = isWhiteBox ? "#141318" : "#FFFFFF";
    const subFill = isWhiteBox ? "#52525B" : "rgba(255,255,255,0.86)";

    const svg = `<svg width="${WIDTH}" height="${HEIGHT}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="scrimTop" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#000000" stop-opacity="0.55"/>
          <stop offset="35%" stop-color="#000000" stop-opacity="0.16"/>
          <stop offset="70%" stop-color="#000000" stop-opacity="0.22"/>
          <stop offset="100%" stop-color="#000000" stop-opacity="0.72"/>
        </linearGradient>
      </defs>
      <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#scrimTop)"/>
      ${progressBarSvg({
        slideNumber: input.slideNumber,
        totalSlides: input.totalSlides,
        y: 120,
        activeColor: "#FFFFFF",
        trackColor: "rgba(255,255,255,0.32)",
      })}
      <rect x="76" y="${cardY}" width="${WIDTH - 152}" height="${cardHeight}" rx="30" fill="${boxFill}"/>
      ${
        kicker
          ? `<rect x="${Math.round(WIDTH / 2 - 140)}" y="${cardY + 34}" width="280" height="44" rx="22" fill="${accent}"/>
             ${svgText({
               lines: [kicker.slice(0, 20)],
               x: WIDTH / 2,
               y: cardY + 63,
               fontSize: 22,
               lineHeight: 26,
               fill: "#FFFFFF",
               weight: 800,
               anchor: "middle",
               letterSpacing: 1.5,
             })}`
          : ""
      }
      ${svgText({
        lines: headlineLines,
        x: WIDTH / 2,
        y: textStartY,
        fontSize,
        lineHeight,
        fill: textFill,
        weight: 800,
        anchor: "middle",
      })}
      ${
        supportLines.length
          ? svgText({
              lines: supportLines,
              x: WIDTH / 2,
              y: textStartY + headlineLines.length * lineHeight + 16,
              fontSize: 32,
              lineHeight: 42,
              fill: subFill,
              weight: 500,
              anchor: "middle",
            })
          : ""
      }
      ${
        isLast && ctaText
          ? `<rect x="210" y="${HEIGHT - 290}" width="${WIDTH - 420}" height="88" rx="44" fill="${accent}"/>
             ${svgText({
               lines: [ctaText.slice(0, 28)],
               x: WIDTH / 2,
               y: HEIGHT - 235,
               fontSize: 34,
               lineHeight: 40,
               fill: "#FFFFFF",
               weight: 800,
               anchor: "middle",
             })}`
          : svgText({
              lines: ["Swipe →"],
              x: WIDTH - 84,
              y: HEIGHT - 212,
              fontSize: 28,
              lineHeight: 32,
              fill: "#FFFFFF",
              weight: 700,
              anchor: "end",
            })
      }
      ${svgText({
        lines: [input.brandName.slice(0, 32)],
        x: 84,
        y: HEIGHT - 212,
        fontSize: 26,
        lineHeight: 30,
        fill: "rgba(255,255,255,0.85)",
        weight: 700,
      })}
    </svg>`;

    const bytes = await sharp(base)
      .composite([{ input: Buffer.from(svg), top: 0, left: 0 }])
      .png()
      .toBuffer();

    return {
      bytes: new Uint8Array(bytes),
      mimeType: "image/png",
      width: WIDTH,
      height: HEIGHT,
      engine: "sharp-svg",
    };
  }

  if (darkCardModes.includes(input.visualMode)) {
    const overlays: OverlayOptions[] = [];
    const headlineLines = wrapLines(input.headline, 18, 4);
    const supportLines = supporting ? wrapLines(supporting, 32, 3) : [];
    const hasPhoto = Boolean(input.sourceImage);

    if (input.sourceImage) {
      const photo = await prepareRoundedPhoto(input.sourceImage, WIDTH - 144, 680, 36);
      overlays.push({ input: photo, top: 880, left: 72 });
    }

    const headlineY = hasPhoto ? 410 : 690;
    const svg = `<svg width="${WIDTH}" height="${HEIGHT}" xmlns="http://www.w3.org/2000/svg">
      <rect width="${WIDTH}" height="${HEIGHT}" fill="${dark}"/>
      ${progressBarSvg({
        slideNumber: input.slideNumber,
        totalSlides: input.totalSlides,
        y: 112,
        activeColor: accent,
        trackColor: "rgba(255,255,255,0.16)",
      })}
      ${
        kicker
          ? `<rect x="72" y="210" width="${Math.min(460, Math.max(170, kicker.length * 22 + 64))}" height="58" rx="29" fill="${accent}"/>
             ${svgText({
               lines: [kicker.slice(0, 22)],
               x: 104,
               y: 248,
               fontSize: 26,
               lineHeight: 30,
               fill: "#FFFFFF",
               weight: 800,
               letterSpacing: 1.8,
             })}`
          : ""
      }
      ${svgText({
        lines: headlineLines,
        x: 72,
        y: headlineY,
        fontSize: hasPhoto ? 76 : 86,
        lineHeight: hasPhoto ? 94 : 106,
        fill: "#FFFFFF",
        weight: 800,
      })}
      ${
        supportLines.length
          ? svgText({
              lines: supportLines,
              x: 72,
              y: headlineY + headlineLines.length * (hasPhoto ? 94 : 106) + 28,
              fontSize: 34,
              lineHeight: 46,
              fill: "rgba(255,255,255,0.74)",
              weight: 500,
            })
          : ""
      }
      ${
        isLast && ctaText
          ? `<rect x="72" y="${HEIGHT - 270}" width="${WIDTH - 144}" height="96" rx="48" fill="${accent}"/>
             ${svgText({
               lines: [ctaText.slice(0, 30)],
               x: WIDTH / 2,
               y: HEIGHT - 210,
               fontSize: 36,
               lineHeight: 40,
               fill: "#FFFFFF",
               weight: 800,
               anchor: "middle",
             })}`
          : svgText({
              lines: ["SWIPE →"],
              x: WIDTH - 72,
              y: HEIGHT - 190,
              fontSize: 26,
              lineHeight: 30,
              fill: accent,
              weight: 800,
              anchor: "end",
              letterSpacing: 1.6,
            })
      }
    </svg>`;

    const bytes = await sharp({
      create: { width: WIDTH, height: HEIGHT, channels: 4, background: dark },
    })
      .composite([{ input: Buffer.from(svg), top: 0, left: 0 }, ...overlays])
      .png()
      .toBuffer();

    return {
      bytes: new Uint8Array(bytes),
      mimeType: "image/png",
      width: WIDTH,
      height: HEIGHT,
      engine: "sharp-svg",
    };
  }

  if (framedModes.includes(input.visualMode)) {
    const overlays: OverlayOptions[] = [];
    const headlineLines = wrapLines(input.headline, 20, 3);
    const supportLines = supporting ? wrapLines(supporting, 34, 2) : [];

    if (input.sourceImage) {
      const frame = await prepareRoundedPhoto(input.sourceImage, 856, 940, 32);
      overlays.push({ input: frame, top: 610, left: 112 });
    }

    const svg = `<svg width="${WIDTH}" height="${HEIGHT}" xmlns="http://www.w3.org/2000/svg">
      <rect width="${WIDTH}" height="${HEIGHT}" fill="${light}"/>
      ${progressBarSvg({
        slideNumber: input.slideNumber,
        totalSlides: input.totalSlides,
        y: 112,
        activeColor: primary,
        trackColor: "rgba(24,24,27,0.14)",
      })}
      ${
        kicker
          ? `<rect x="72" y="176" width="${Math.min(420, Math.max(160, kicker.length * 20 + 56))}" height="50" rx="25" fill="${accent}"/>
             ${svgText({
               lines: [kicker.slice(0, 22)],
               x: 100,
               y: 209,
               fontSize: 23,
               lineHeight: 26,
               fill: "#FFFFFF",
               weight: 800,
               letterSpacing: 1.5,
             })}`
          : ""
      }
      ${svgText({
        lines: headlineLines,
        x: 72,
        y: 312,
        fontSize: 66,
        lineHeight: 82,
        fill: dark,
        weight: 800,
      })}
      <rect x="92" y="590" width="896" height="980" rx="44" fill="#FFFFFF" stroke="rgba(24,24,27,0.10)" stroke-width="3"/>
      ${
        supportLines.length
          ? svgText({
              lines: supportLines,
              x: WIDTH / 2,
              y: 1648,
              fontSize: 30,
              lineHeight: 40,
              fill: "#4A464C",
              weight: 500,
              anchor: "middle",
            })
          : ""
      }
    </svg>`;

    const bytes = await sharp({
      create: { width: WIDTH, height: HEIGHT, channels: 4, background: light },
    })
      .composite([{ input: Buffer.from(svg), top: 0, left: 0 }, ...overlays])
      .png()
      .toBuffer();

    return {
      bytes: new Uint8Array(bytes),
      mimeType: "image/png",
      width: WIDTH,
      height: HEIGHT,
      engine: "sharp-svg",
    };
  }

  // Light editorial / iPhone Notes fallback
  const overlays: OverlayOptions[] = [];
  const headlineLines = wrapLines(input.headline, 19, 4);
  const supportLines = supporting ? wrapLines(supporting, 34, 3) : [];
  const hasPhoto = Boolean(input.sourceImage);

  if (input.sourceImage) {
    const photo = await prepareRoundedPhoto(input.sourceImage, WIDTH - 144, 780, 32);
    overlays.push({ input: photo, top: 240, left: 72 });
  }

  const logoResult = input.logo
    ? await prepareLogoOverlay(input.logo, 180, 56)
    : null;
  if (logoResult) {
    overlays.push({ input: logoResult.buffer, top: HEIGHT - 205, left: 72 });
  }

  const textTop = hasPhoto ? 1120 : 620;
  const svg = `<svg width="${WIDTH}" height="${HEIGHT}" xmlns="http://www.w3.org/2000/svg">
    <rect width="${WIDTH}" height="${HEIGHT}" fill="${light}"/>
    ${progressBarSvg({
      slideNumber: input.slideNumber,
      totalSlides: input.totalSlides,
      y: 112,
      activeColor: accent,
      trackColor: "rgba(24,24,27,0.14)",
    })}
    ${svgText({
      lines: [kicker || `SLIDE 0${input.slideNumber}`],
      x: 72,
      y: 192,
      fontSize: 24,
      lineHeight: 28,
      fill: accent,
      weight: 800,
      letterSpacing: 2.2,
    })}
    ${svgText({
      lines: headlineLines,
      x: 72,
      y: textTop,
      fontSize: hasPhoto ? 68 : 82,
      lineHeight: hasPhoto ? 86 : 102,
      fill: dark,
      weight: 800,
    })}
    ${
      supportLines.length
        ? svgText({
            lines: supportLines,
            x: 72,
            y: textTop + headlineLines.length * (hasPhoto ? 86 : 102) + 26,
            fontSize: 32,
            lineHeight: 44,
            fill: "#534F56",
            weight: 500,
          })
        : ""
    }
  </svg>`;

  const bytes = await sharp({
    create: { width: WIDTH, height: HEIGHT, channels: 4, background: light },
  })
    .composite([{ input: Buffer.from(svg), top: 0, left: 0 }, ...overlays])
    .png()
    .toBuffer();

  return {
    bytes: new Uint8Array(bytes),
    mimeType: "image/png",
    width: WIDTH,
    height: HEIGHT,
    engine: "sharp-svg",
  };
}

/**
 * Renders a batch of 1080x1920 TikTok slideshow slides, reusing a single
 * Playwright Chromium browser when available and falling back to Sharp/SVG.
 */
export async function renderTikTokSlideshowBatch(
  inputs: RenderTikTokSlideshowSlideInput[],
): Promise<RenderedTikTokSlide[]> {
  if (inputs.length === 0) return [];
  const wantsSharpOnly = inputs.every((item) => item.preferSharpFallback);
  if (!wantsSharpOnly) {
    const htmlResults = await renderViaPlaywrightHtml(inputs);
    if (htmlResults && htmlResults.length === inputs.length) {
      return htmlResults;
    }
  }
  const results: RenderedTikTokSlide[] = [];
  for (const item of inputs) {
    results.push(await renderViaSharpSvg(item));
  }
  return results;
}

/**
 * Renders a single 1080x1920 TikTok Photo Mode slide using BrandForge's
 * Canva-style HTML/CSS renderer (with automatic Sharp/SVG fallback).
 */
export async function renderTikTokSlideshowSlide(
  input: RenderTikTokSlideshowSlideInput,
): Promise<RenderedTikTokSlide> {
  const [rendered] = await renderTikTokSlideshowBatch([input]);
  return rendered!;
}
