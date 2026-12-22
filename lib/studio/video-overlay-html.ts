import type { TikTokTextOverlayStyle } from "./templates";

export type VideoOverlayPreviewHtmlInput = {
  overlayStyle: TikTokTextOverlayStyle;
  overlayText: string;
  brandName: string;
  sceneLabel: string;
  durationSeconds: number;
  audioMode: "ambient" | "muted";
  palette: {
    bgFrom: string;
    bgVia?: string;
    bgTo: string;
    accent: string;
  };
  clipUrl?: string | null;
  posterUrl?: string | null;
  isAiCreator?: boolean;
  tiktokFontUrl?: string | null;
};

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function splitCaptionLines(text: string, maxCharsPerLine = 24): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return ["add your on-screen TikTok hook here"];
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    if (!current) {
      current = word;
    } else if ((current + " " + word).length <= maxCharsPerLine) {
      current += " " + word;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 7);
}

/**
 * Generates a crisp, native 1080x1920 vertical HTML/CSS frame matching real
 * TikTok text-over-video posts (Classic Outline, White Box, Subtitle Pill).
 * Uses real photographic B-roll / creator frames with zero fake UI clutter.
 */
export function buildVideoOverlayHtml(
  input: VideoOverlayPreviewHtmlInput,
): string {
  const fontUrl = input.tiktokFontUrl?.trim() || "/fonts/TikTokSans.ttf";
  const lines = splitCaptionLines(input.overlayText);

  let textBlockHtml = "";
  if (input.overlayStyle === "classic_outline") {
    textBlockHtml = `
      <div style="max-width:860px;text-align:center;font-size:52px;font-weight:700;line-height:1.22;letter-spacing:-0.015em;color:#FFFFFF;-webkit-text-stroke:10px #111111;paint-order:stroke fill;text-shadow:0 6px 24px rgba(0,0,0,0.45);">
        ${lines.map((line) => `<div>${escapeHtml(line)}</div>`).join("")}
      </div>`;
  } else if (input.overlayStyle === "white_box") {
    textBlockHtml = `
      <div style="display:flex;flex-direction:column;align-items:center;gap:6px;max-width:860px;">
        ${lines
          .map(
            (line) =>
              `<span style="display:inline-block;background:#FFFFFF;color:#111111;padding:10px 26px;border-radius:16px;font-size:46px;font-weight:700;line-height:1.18;box-shadow:0 8px 28px rgba(0,0,0,0.22);">${escapeHtml(line)}</span>`,
          )
          .join("")}
      </div>`;
  } else {
    // subtitle_pill — positioned in lower third for talking-head creator clips
    textBlockHtml = `
      <div style="max-width:840px;background:rgba(17,17,19,0.74);border:1.5px solid rgba(255,255,255,0.16);backdrop-filter:blur(16px);border-radius:24px;padding:24px 36px;text-align:center;color:#FFFFFF;font-size:42px;font-weight:600;line-height:1.28;box-shadow:0 18px 44px rgba(0,0,0,0.34);">
        ${lines.map((line) => `<div>${escapeHtml(line)}</div>`).join("")}
      </div>`;
  }

  const bgGradient = input.palette.bgVia
    ? `linear-gradient(160deg, ${input.palette.bgFrom} 0%, ${input.palette.bgVia} 52%, ${input.palette.bgTo} 100%)`
    : `linear-gradient(160deg, ${input.palette.bgFrom} 0%, ${input.palette.bgTo} 100%)`;

  const mediaLayer = input.clipUrl
    ? `<video src="${escapeHtml(input.clipUrl)}" autoplay muted loop playsinline style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;"></video>`
    : input.posterUrl
      ? `<img src="${escapeHtml(input.posterUrl)}" alt="" class="ambient-scene" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;" />`
      : `<div class="ambient-scene" style="position:absolute;inset:0;background:${bgGradient};"></div>`;

  // Creator talking-head clips keep the face clear and place captions in the lower third
  const textPositionStyle =
    input.isAiCreator || input.overlayStyle === "subtitle_pill"
      ? "inset:auto 80px 260px 80px;align-items:flex-end;"
      : "inset:240px 80px 300px 80px;align-items:center;";

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1080, height=1920" />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@600;700;800&display=swap" rel="stylesheet" />
    <style>
      @font-face {
        font-family: "TikTok Sans";
        src: url("${fontUrl}") format("truetype");
        font-weight: 400 900;
        font-style: normal;
        font-display: swap;
      }
      @keyframes slowPan {
        0% { transform: scale(1) translate3d(0, 0, 0); }
        50% { transform: scale(1.04) translate3d(-8px, -10px, 0); }
        100% { transform: scale(1) translate3d(0, 0, 0); }
      }
      * { box-sizing: border-box; }
      html, body {
        margin: 0;
        padding: 0;
        width: 1080px;
        height: 1920px;
        overflow: hidden;
        font-family: "TikTok Sans", "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif;
        -webkit-font-smoothing: antialiased;
        background: #141318;
      }
      .ambient-scene {
        animation: slowPan 16s ease-in-out infinite;
      }
    </style>
  </head>
  <body>
    <div style="position:relative;width:1080px;height:1920px;overflow:hidden;">
      ${mediaLayer}
      <div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,0.14) 0%,rgba(0,0,0,0.04) 45%,rgba(0,0,0,0.42) 100%);"></div>

      <!-- Native safe-zone TikTok text overlay -->
      <div style="position:absolute;${textPositionStyle}display:flex;justify-content:center;">
        ${textBlockHtml}
      </div>
    </div>
  </body>
</html>`;
}
