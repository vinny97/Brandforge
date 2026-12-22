import "server-only";

import sharp, { type OverlayOptions } from "sharp";

import type { TikTokSlideRole, TikTokSlideshowVisualMode } from "./types";

const WIDTH = 1080;
const HEIGHT = 1920;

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
};

export type RenderedTikTokSlide = {
  bytes: Uint8Array;
  mimeType: "image/png";
  width: number;
  height: number;
};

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
  stroke?: string;
  strokeWidth?: number;
}): string {
  const anchor = input.anchor ?? "start";
  const weight = input.weight ?? 700;
  const strokeAttr = input.stroke
    ? ` stroke="${input.stroke}" stroke-width="${input.strokeWidth ?? 6}" paint-order="stroke" stroke-linejoin="round"`
    : "";
  const spacingAttr =
    input.letterSpacing !== undefined
      ? ` letter-spacing="${input.letterSpacing}"`
      : "";
  return `<text x="${input.x}" y="${input.y}" fill="${input.fill}" font-family="Inter, -apple-system, BlinkMacSystemFont, Helvetica Neue, Arial, sans-serif" font-size="${input.fontSize}" font-weight="${weight}" text-anchor="${anchor}"${spacingAttr}${strokeAttr}>${input.lines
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

/**
 * Renders a 1080x1920 TikTok Photo Mode slide tailored to one of four
 * Fastlane/Reelbase-inspired visual modes:
 * - native_tiktok: Full-bleed photo + TikTok-native text pill & organic overlay
 * - bold_contrast: Dark editorial card + oversized typography + numbered badge
 * - product_showcase: Tinted backdrop + rounded device/product frame
 * - branded_editorial: Light editorial card + brand palette + structured photo
 */
export async function renderTikTokSlideshowSlide(
  input: RenderTikTokSlideshowSlideInput,
): Promise<RenderedTikTokSlide> {
  const primary = safeHex(input.colors.primary, "#18181B");
  const accent = safeHex(input.colors.accent, "#FF5C35");
  const dark = safeHex(input.colors.dark, "#141318");
  const light = safeHex(input.colors.light, "#FAF8F5");

  const kicker = (input.kicker ?? "").trim().toUpperCase();
  const isLast = input.slideNumber >= input.totalSlides || input.role === "cta";
  const ctaText = (input.callToAction ?? "").trim();
  const supporting = (input.supportingCopy ?? "").trim();

  if (input.visualMode === "native_tiktok") {
    const base = input.sourceImage
      ? await sharp(input.sourceImage)
          .resize(WIDTH, HEIGHT, { fit: "cover", position: "center" })
          .png()
          .toBuffer()
      : await sharp({
          create: {
            width: WIDTH,
            height: HEIGHT,
            channels: 4,
            background: dark,
          },
        })
          .png()
          .toBuffer();

    const headlineLines = wrapLines(input.headline, 21, 4);
    const supportLines = supporting ? wrapLines(supporting, 34, 2) : [];
    const fontSize = input.role === "hook" ? 72 : 62;
    const lineHeight = Math.round(fontSize * 1.24);
    const cardPaddingY = 44;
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

    const svg = `<svg width="${WIDTH}" height="${HEIGHT}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="scrimTop" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#000000" stop-opacity="0.58"/>
          <stop offset="35%" stop-color="#000000" stop-opacity="0.18"/>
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
      <rect x="72" y="156" width="132" height="46" rx="23" fill="rgba(0,0,0,0.48)"/>
      ${svgText({
        lines: [`${input.slideNumber} / ${input.totalSlides}`],
        x: 138,
        y: 187,
        fontSize: 24,
        lineHeight: 28,
        fill: "#FFFFFF",
        weight: 700,
        anchor: "middle",
      })}
      <rect x="76" y="${cardY}" width="${WIDTH - 152}" height="${cardHeight}" rx="34" fill="rgba(18,16,22,0.78)" stroke="rgba(255,255,255,0.16)" stroke-width="2"/>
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
        fill: "#FFFFFF",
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
              fill: "rgba(255,255,255,0.86)",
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
          : `<rect x="${WIDTH - 280}" y="${HEIGHT - 250}" width="208" height="58" rx="29" fill="rgba(255,255,255,0.18)"/>
             ${svgText({
               lines: ["Swipe →"],
               x: WIDTH - 176,
               y: HEIGHT - 212,
               fontSize: 26,
               lineHeight: 30,
               fill: "#FFFFFF",
               weight: 700,
               anchor: "middle",
             })}`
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

    return { bytes: new Uint8Array(bytes), mimeType: "image/png", width: WIDTH, height: HEIGHT };
  }

  if (input.visualMode === "bold_contrast") {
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
      <defs>
        <radialGradient id="glow" cx="85%" cy="15%" r="60%">
          <stop offset="0%" stop-color="${accent}" stop-opacity="0.28"/>
          <stop offset="100%" stop-color="${dark}" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="${WIDTH}" height="${HEIGHT}" fill="${dark}"/>
      <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#glow)"/>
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
        fontSize: hasPhoto ? 78 : 88,
        lineHeight: hasPhoto ? 96 : 108,
        fill: "#FFFFFF",
        weight: 800,
      })}
      ${
        supportLines.length
          ? svgText({
              lines: supportLines,
              x: 72,
              y: headlineY + headlineLines.length * (hasPhoto ? 96 : 108) + 28,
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
          : `${svgText({
              lines: [`${input.brandName.slice(0, 28)}  ·  ${input.slideNumber}/${input.totalSlides}`],
              x: 72,
              y: HEIGHT - 190,
              fontSize: 26,
              lineHeight: 30,
              fill: "rgba(255,255,255,0.6)",
              weight: 600,
            })}
            ${svgText({
              lines: ["SWIPE →"],
              x: WIDTH - 72,
              y: HEIGHT - 190,
              fontSize: 26,
              lineHeight: 30,
              fill: accent,
              weight: 800,
              anchor: "end",
              letterSpacing: 1.6,
            })}`
      }
    </svg>`;

    const bytes = await sharp({
      create: { width: WIDTH, height: HEIGHT, channels: 4, background: dark },
    })
      .composite([{ input: Buffer.from(svg), top: 0, left: 0 }, ...overlays])
      .png()
      .toBuffer();

    return { bytes: new Uint8Array(bytes), mimeType: "image/png", width: WIDTH, height: HEIGHT };
  }

  if (input.visualMode === "product_showcase") {
    const overlays: OverlayOptions[] = [];
    const headlineLines = wrapLines(input.headline, 20, 3);
    const supportLines = supporting ? wrapLines(supporting, 34, 2) : [];

    if (input.sourceImage) {
      const frame = await prepareRoundedPhoto(input.sourceImage, 856, 940, 36);
      overlays.push({ input: frame, top: 610, left: 112 });
    }

    const svg = `<svg width="${WIDTH}" height="${HEIGHT}" xmlns="http://www.w3.org/2000/svg">
      <rect width="${WIDTH}" height="${HEIGHT}" fill="${light}"/>
      <rect x="0" y="0" width="${WIDTH}" height="520" fill="${primary}" opacity="0.06"/>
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
      <rect x="92" y="590" width="896" height="980" rx="48" fill="#FFFFFF" stroke="rgba(24,24,27,0.10)" stroke-width="3"/>
      ${
        !input.sourceImage
          ? svgText({
              lines: [input.brandName.slice(0, 24)],
              x: WIDTH / 2,
              y: 1080,
              fontSize: 54,
              lineHeight: 64,
              fill: primary,
              weight: 800,
              anchor: "middle",
            })
          : ""
      }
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
      ${
        isLast && ctaText
          ? `<rect x="140" y="${HEIGHT - 236}" width="${WIDTH - 280}" height="88" rx="44" fill="${primary}"/>
             ${svgText({
               lines: [ctaText.slice(0, 28)],
               x: WIDTH / 2,
               y: HEIGHT - 180,
               fontSize: 34,
               lineHeight: 40,
               fill: "#FFFFFF",
               weight: 800,
               anchor: "middle",
             })}`
          : `${svgText({
              lines: [input.brandName.slice(0, 28)],
              x: 72,
              y: HEIGHT - 170,
              fontSize: 28,
              lineHeight: 32,
              fill: dark,
              weight: 700,
            })}
            ${svgText({
              lines: [`${input.slideNumber} / ${input.totalSlides}  →`],
              x: WIDTH - 72,
              y: HEIGHT - 170,
              fontSize: 26,
              lineHeight: 30,
              fill: accent,
              weight: 800,
              anchor: "end",
            })}`
      }
    </svg>`;

    const bytes = await sharp({
      create: { width: WIDTH, height: HEIGHT, channels: 4, background: light },
    })
      .composite([{ input: Buffer.from(svg), top: 0, left: 0 }, ...overlays])
      .png()
      .toBuffer();

    return { bytes: new Uint8Array(bytes), mimeType: "image/png", width: WIDTH, height: HEIGHT };
  }

  // Default: branded_editorial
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
    overlays.push({
      input: logoResult.buffer,
      top: HEIGHT - 205,
      left: 72,
    });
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
      lines: [`0${input.slideNumber} / 0${input.totalSlides}`],
      x: WIDTH - 72,
      y: 192,
      fontSize: 24,
      lineHeight: 28,
      fill: "rgba(24,24,27,0.5)",
      weight: 700,
      anchor: "end",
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
    <line x1="72" y1="${HEIGHT - 250}" x2="${WIDTH - 72}" y2="${HEIGHT - 250}" stroke="rgba(24,24,27,0.12)" stroke-width="2"/>
    ${
      !logoResult
        ? svgText({
            lines: [input.brandName.slice(0, 28)],
            x: 72,
            y: HEIGHT - 172,
            fontSize: 28,
            lineHeight: 32,
            fill: dark,
            weight: 700,
          })
        : ""
    }
    ${
      isLast && ctaText
        ? `<rect x="${WIDTH - 432}" y="${HEIGHT - 216}" width="360" height="72" rx="36" fill="${accent}"/>
           ${svgText({
             lines: [ctaText.slice(0, 22)],
             x: WIDTH - 252,
             y: HEIGHT - 170,
             fontSize: 26,
             lineHeight: 30,
             fill: "#FFFFFF",
             weight: 800,
             anchor: "middle",
           })}`
        : svgText({
            lines: ["Swipe →"],
            x: WIDTH - 72,
            y: HEIGHT - 172,
            fontSize: 28,
            lineHeight: 32,
            fill: accent,
            weight: 800,
            anchor: "end",
          })
    }
  </svg>`;

  const bytes = await sharp({
    create: { width: WIDTH, height: HEIGHT, channels: 4, background: light },
  })
    .composite([{ input: Buffer.from(svg), top: 0, left: 0 }, ...overlays])
    .png()
    .toBuffer();

  return { bytes: new Uint8Array(bytes), mimeType: "image/png", width: WIDTH, height: HEIGHT };
}
