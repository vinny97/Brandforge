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

function splitCaptionLines(text: string, maxCharsPerLine = 26): string[] {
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
  return lines.slice(0, 8);
}

/**
 * Generates a crisp 1080x1920 vertical HTML/CSS composition matching native
 * TikTok text-over-B-roll video formats (Classic Outline, White Box, Subtitle Pill).
 * Works both for instant iframe previews in Studio and HyperFrames compositing.
 */
export function buildVideoOverlayHtml(
  input: VideoOverlayPreviewHtmlInput,
): string {
  const fontUrl = input.tiktokFontUrl?.trim() || "/fonts/TikTokSans.ttf";
  const lines = splitCaptionLines(input.overlayText);
  const safeScene = escapeHtml(input.sceneLabel);
  const safeBrand = escapeHtml(input.brandName || "Brand");

  let textBlockHtml = "";
  if (input.overlayStyle === "classic_outline") {
    textBlockHtml = `
      <div style="max-width:860px;text-align:center;font-size:56px;font-weight:800;line-height:1.22;letter-spacing:-0.015em;color:#FFFFFF;-webkit-text-stroke:3.5px #111111;paint-order:stroke fill;text-shadow:0 4px 18px rgba(0,0,0,0.68);">
        ${lines.map((line) => `<div>${escapeHtml(line)}</div>`).join("")}
      </div>`;
  } else if (input.overlayStyle === "white_box") {
    textBlockHtml = `
      <div style="display:flex;flex-direction:column;align-items:center;gap:10px;max-width:860px;">
        ${lines
          .map(
            (line) =>
              `<span style="display:inline-block;background:#FFFFFF;color:#111111;padding:12px 28px;border-radius:16px;font-size:50px;font-weight:800;line-height:1.18;box-shadow:0 8px 24px rgba(0,0,0,0.32);">${escapeHtml(line)}</span>`,
          )
          .join("")}
      </div>`;
  } else {
    // subtitle_pill
    textBlockHtml = `
      <div style="max-width:860px;background:rgba(15,15,18,0.78);border:2px solid rgba(255,255,255,0.18);backdrop-filter:blur(12px);border-radius:26px;padding:30px 40px;text-align:center;color:#FFFFFF;font-size:48px;font-weight:700;line-height:1.28;box-shadow:0 18px 46px rgba(0,0,0,0.45);">
        ${lines.map((line) => `<div>${escapeHtml(line)}</div>`).join("")}
      </div>`;
  }

  const bgGradient = input.palette.bgVia
    ? `linear-gradient(160deg, ${input.palette.bgFrom} 0%, ${input.palette.bgVia} 52%, ${input.palette.bgTo} 100%)`
    : `linear-gradient(160deg, ${input.palette.bgFrom} 0%, ${input.palette.bgTo} 100%)`;

  const videoBackground = input.clipUrl
    ? `<video src="${escapeHtml(input.clipUrl)}" autoplay muted loop playsinline style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;"></video>`
    : `<div class="ambient-scene" style="position:absolute;inset:0;background:${bgGradient};">
         <div style="position:absolute;top:14%;left:12%;width:520px;height:520px;border-radius:999px;background:${input.palette.accent};opacity:0.22;filter:blur(95px);"></div>
         <div style="position:absolute;bottom:18%;right:8%;width:480px;height:480px;border-radius:999px;background:#FFFFFF;opacity:0.08;filter:blur(80px);"></div>
         ${
           input.isAiCreator
             ? `<div style="position:absolute;bottom:140px;left:50%;transform:translateX(-50%);width:420px;height:560px;border-radius:210px 210px 48px 48px;background:linear-gradient(180deg,rgba(255,255,255,0.14),rgba(255,255,255,0.03));border:2px solid rgba(255,255,255,0.12);"></div>`
             : ""
         }
       </div>`;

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
        50% { transform: scale(1.06) translate3d(-12px, -16px, 0); }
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
        animation: slowPan 14s ease-in-out infinite;
      }
    </style>
  </head>
  <body>
    <div style="position:relative;width:1080px;height:1920px;overflow:hidden;">
      ${videoBackground}
      <div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,0.28) 0%,rgba(0,0,0,0.12) 45%,rgba(0,0,0,0.52) 100%);"></div>

      <!-- Top metadata pill -->
      <div style="position:absolute;top:110px;left:56px;right:56px;display:flex;align-items:center;justify-content:space-between;">
        <span style="background:rgba(0,0,0,0.48);border:1.5px solid rgba(255,255,255,0.18);color:#FFFFFF;padding:12px 24px;border-radius:999px;font-size:24px;font-weight:700;backdrop-filter:blur(8px);">
          ${safeScene} · ${input.durationSeconds}s
        </span>
        <span style="background:rgba(0,0,0,0.48);border:1.5px solid rgba(255,255,255,0.18);color:rgba(255,255,255,0.88);padding:12px 22px;border-radius:999px;font-size:22px;font-weight:600;backdrop-filter:blur(8px);">
          ${input.audioMode === "ambient" ? "♪ Ambient audio" : "Muted · Add TikTok sound"}
        </span>
      </div>

      <!-- Safe-zone centered TikTok text overlay -->
      <div style="position:absolute;inset:260px 80px 320px 80px;display:flex;align-items:center;justify-content:center;">
        ${textBlockHtml}
      </div>

      <!-- Subtle bottom TikTok chrome hint -->
      <div style="position:absolute;bottom:108px;left:56px;right:156px;color:#FFFFFF;">
        <div style="font-size:28px;font-weight:700;text-shadow:0 2px 10px rgba(0,0,0,0.6);">@${safeBrand.toLowerCase().replace(/[^a-z0-9]/g, "") || "brand"}</div>
        <div style="margin-top:8px;font-size:24px;color:rgba(255,255,255,0.82);text-shadow:0 2px 10px rgba(0,0,0,0.6);">B-roll clip is generated &amp; composited with your text automatically.</div>
      </div>
    </div>
  </body>
</html>`;
}
