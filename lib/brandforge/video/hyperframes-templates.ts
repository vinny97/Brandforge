import type { AiVideoReelInput } from "./ai-video-reel";
import { reelDuration, type ReelInput } from "./types";

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function safeCssColor(value: string, fallback: string): string {
  const trimmed = value.trim();
  if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(trimmed)) {
    return trimmed;
  }
  if (/^rgba?\(\s*\d+\s*,\s*\d+\s*,\s*\d+(?:\s*,\s*[\d.]+)?\s*\)$/.test(trimmed)) {
    return trimmed;
  }
  return fallback;
}

function safeFontFamily(value: string, fallback: string): string {
  const cleaned = value.replace(/[^a-zA-Z0-9 ,'"-]/g, "").trim();
  return cleaned.length > 0 ? cleaned : fallback;
}

export interface ResolvedReelMedia {
  logoSrc: string | null;
  sceneImageSrcs: Array<string | null>;
  audioSrc: string | null;
}

export interface ResolvedAiBrollMedia {
  clipSrc: string;
}

const COMPOSITION_BADGES: Record<ReelInput["composition"], string> = {
  animated_offer: "Featured offer",
  product_spotlight: "Product spotlight",
  service_spotlight: "Service spotlight",
  three_quick_tips: "Quick tips",
  testimonial: "Customer story",
  carousel_to_reel: "Weekly highlight",
};

const MOTION_CONFIG: Record<
  ReelInput["motionStyle"],
  { ease: string; enterY: number; kenBurnsScale: number; cardRadius: number }
> = {
  minimal: { ease: "power2.out", enterY: 18, kenBurnsScale: 1.05, cardRadius: 18 },
  bold: { ease: "power4.out", enterY: 36, kenBurnsScale: 1.1, cardRadius: 14 },
  premium: { ease: "power3.out", enterY: 24, kenBurnsScale: 1.07, cardRadius: 22 },
  playful: { ease: "back.out(1.4)", enterY: 30, kenBurnsScale: 1.08, cardRadius: 26 },
};

/**
 * Generates a self-contained, deterministic 1080×1920 HyperFrames HTML composition
 * from scraped brand identity, real business photos, and structured scene copy.
 */
export function buildHyperframesReelHtml(
  input: ReelInput,
  media?: ResolvedReelMedia,
): string {
  const totalFrames = reelDuration(input);
  const totalSeconds = Number((totalFrames / input.fps).toFixed(3));
  const motion = MOTION_CONFIG[input.motionStyle];

  const bg = safeCssColor(input.brand.colours.background, "#FAF9F7");
  const fg = safeCssColor(input.brand.colours.foreground, "#18181B");
  const accent = safeCssColor(input.brand.colours.accent, "#EA5837");
  const secondary = safeCssColor(input.brand.colours.secondary, "#52525B");
  const headingFont = safeFontFamily(
    input.brand.fonts.heading,
    '"Instrument Serif", Georgia, serif',
  );
  const bodyFont = safeFontFamily(
    input.brand.fonts.body,
    '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif',
  );

  const logoSrc = media ? media.logoSrc : input.brand.logoUrl;
  const audioSrc = media ? media.audioSrc : (input.audioUrl ?? null);
  const badgeLabel = COMPOSITION_BADGES[input.composition];

  let cursorSeconds = 0;
  const sceneEntries = input.scenes.map((scene, index) => {
    const start = Number(cursorSeconds.toFixed(3));
    const duration = Number((scene.durationFrames / input.fps).toFixed(3));
    cursorSeconds += scene.durationFrames / input.fps;
    const imageSrc = media
      ? (media.sceneImageSrcs[index] ?? null)
      : scene.imageUrl;
    const isLast = index === input.scenes.length - 1;
    const stepPrefix =
      input.composition === "three_quick_tips"
        ? `Tip 0${index + 1}`
        : `0${index + 1}`;

    return {
      index,
      start,
      duration,
      headline: scene.headline,
      body: scene.body,
      imageSrc,
      isLast,
      stepPrefix,
    };
  });

  const scenesMarkup = sceneEntries
    .map((s) => {
      const photoHtml = s.imageSrc
        ? `
          <div class="photo-frame">
            <img id="scene-img-${s.index}" class="scene-photo" src="${escapeHtml(s.imageSrc)}" alt="${escapeHtml(s.headline)}" />
          </div>`
        : "";

      const quoteMark =
        input.composition === "testimonial"
          ? `<div class="quote-mark" data-layout-ignore>“</div>`
          : "";

      const ctaHtml = s.isLast
        ? `<div id="scene-cta-${s.index}" class="cta-pill">${escapeHtml(input.callToAction)}</div>`
        : "";

      return `
      <section
        id="scene-${s.index}"
        class="clip scene"
        data-start="${s.start}"
        data-duration="${s.duration}"
        data-track-index="${s.index}"
      >
        <div id="scene-kicker-${s.index}" class="kicker">
          <span class="kicker-num">${escapeHtml(s.stepPrefix)}</span>
          <span>·</span>
          <span>${escapeHtml(badgeLabel)}</span>
        </div>
        ${photoHtml}
        <div class="copy-block">
          ${quoteMark}
          <h1 id="scene-h1-${s.index}" class="scene-headline">${escapeHtml(s.headline)}</h1>
          ${s.body.trim() ? `<p id="scene-body-${s.index}" class="scene-body">${escapeHtml(s.body)}</p>` : ""}
          ${ctaHtml}
        </div>
      </section>`;
    })
    .join("\n");

  const audioMarkup = audioSrc
    ? `<audio id="reel-bgm" src="${escapeHtml(audioSrc)}" data-start="0" data-duration="${totalSeconds}" data-volume="${input.audioVolume}" data-fade-in="0.3" data-fade-out="0.8"></audio>`
    : "";

  const gsapCalls = sceneEntries
    .map((s) => {
      const exitStart = Number(Math.max(s.start + 0.3, s.start + s.duration - 0.28).toFixed(3));
      const imgAnim = s.imageSrc
        ? `tl.fromTo("#scene-img-${s.index}", { scale: 1.0 }, { scale: ${motion.kenBurnsScale}, duration: ${s.duration}, ease: "none" }, ${s.start});`
        : "";
      const ctaAnim = s.isLast
        ? `tl.fromTo("#scene-cta-${s.index}", { opacity: 0, y: 18, scale: 0.96 }, { opacity: 1, y: 0, scale: 1, duration: 0.36, ease: "${motion.ease}" }, ${Number((s.start + 0.38).toFixed(3))});`
        : "";
      const exitAnim = s.isLast
        ? ""
        : `tl.to("#scene-${s.index}", { opacity: 0, y: -20, duration: 0.26, ease: "power2.in" }, ${exitStart});`;

      return `
      tl.fromTo("#scene-kicker-${s.index}", { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.3, ease: "${motion.ease}" }, ${Number((s.start + 0.05).toFixed(3))});
      tl.fromTo("#scene-h1-${s.index}", { opacity: 0, y: ${motion.enterY} }, { opacity: 1, y: 0, duration: 0.42, ease: "${motion.ease}" }, ${Number((s.start + 0.14).toFixed(3))});
      ${s.body.trim() ? `tl.fromTo("#scene-body-${s.index}", { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.36, ease: "${motion.ease}" }, ${Number((s.start + 0.26).toFixed(3))});` : ""}
      ${imgAnim}
      ${ctaAnim}
      ${exitAnim}`;
    })
    .join("\n");

  const logoMarkup = logoSrc
    ? `<img class="brand-logo" src="${escapeHtml(logoSrc)}" alt="${escapeHtml(input.brand.name)}" />`
    : `<div class="brand-monogram" data-layout-ignore>${escapeHtml(input.brand.name.slice(0, 1).toUpperCase())}</div>`;

  return `<!doctype html>
<html lang="en" data-resolution="portrait">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1080, height=1920" />
    <title>${escapeHtml(input.brand.name)} — ${escapeHtml(badgeLabel)}</title>
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link
      href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
      rel="stylesheet"
    />
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
    <style>
      :root {
        --bg: ${bg};
        --fg: ${fg};
        --accent: ${accent};
        --secondary: ${secondary};
        --font-heading: ${headingFont};
        --font-body: ${bodyFont};
        --radius: ${motion.cardRadius}px;
      }
      * { margin: 0; padding: 0; box-sizing: border-box; }
      html, body {
        width: 1080px;
        height: 1920px;
        overflow: hidden;
        background: var(--bg);
        color: var(--fg);
        font-family: var(--font-body);
        -webkit-font-smoothing: antialiased;
      }
      #root {
        position: relative;
        width: 1080px;
        height: 1920px;
        overflow: hidden;
        background: var(--bg);
      }
      .grid-bg {
        position: absolute;
        inset: 0;
        background-image:
          linear-gradient(to right, rgba(24, 24, 27, 0.04) 1px, transparent 1px),
          linear-gradient(to bottom, rgba(24, 24, 27, 0.04) 1px, transparent 1px);
        background-size: 90px 90px;
        pointer-events: none;
      }
      .progress-track {
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        height: 6px;
        background: rgba(24, 24, 27, 0.08);
        z-index: 50;
      }
      .progress-fill {
        width: 100%;
        height: 100%;
        background: var(--accent);
        transform-origin: left center;
        transform: scaleX(0);
      }
      .top-chrome {
        position: absolute;
        top: 150px;
        left: 96px;
        right: 96px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        z-index: 40;
      }
      .brand-chip {
        display: flex;
        align-items: center;
        gap: 14px;
      }
      .brand-logo {
        width: 48px;
        height: 48px;
        border-radius: 12px;
        object-fit: cover;
        display: block;
      }
      .brand-monogram {
        width: 48px;
        height: 48px;
        border-radius: 12px;
        background: var(--accent);
        color: #ffffff;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 26px;
        font-weight: 700;
      }
      .brand-name {
        font-size: 28px;
        font-weight: 700;
        letter-spacing: -0.02em;
        color: var(--fg);
      }
      .clip.scene {
        position: absolute;
        inset: 0;
        padding: 235px 96px 360px 96px;
        display: flex;
        flex-direction: column;
        justify-content: center;
        gap: 28px;
        z-index: 10;
      }
      .kicker {
        display: inline-flex;
        align-items: center;
        gap: 10px;
        font-size: 28px;
        font-weight: 500;
        color: var(--secondary);
      }
      .kicker-num {
        color: var(--accent);
        font-weight: 700;
        font-variant-numeric: tabular-nums;
      }
      .photo-frame {
        width: 100%;
        height: 620px;
        border-radius: var(--radius);
        overflow: hidden;
        border: 1px solid rgba(24, 24, 27, 0.1);
        box-shadow: 0 24px 60px rgba(24, 24, 27, 0.08);
        background: #ffffff;
      }
      .scene-photo {
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
      }
      .copy-block {
        display: flex;
        flex-direction: column;
        gap: 18px;
      }
      .quote-mark {
        font-family: var(--font-heading);
        font-size: 96px;
        line-height: 0.6;
        color: var(--accent);
      }
      .scene-headline {
        font-family: var(--font-heading);
        font-weight: 600;
        font-size: 74px;
        line-height: 1.06;
        letter-spacing: -0.02em;
        color: var(--fg);
      }
      .scene-body {
        font-size: 32px;
        line-height: 1.4;
        color: var(--secondary);
      }
      .cta-pill {
        margin-top: 12px;
        align-self: flex-start;
        background: var(--accent);
        color: #ffffff;
        font-size: 32px;
        font-weight: 600;
        padding: 22px 42px;
        border-radius: 16px;
        letter-spacing: -0.01em;
        box-shadow: 0 18px 40px rgba(24, 24, 27, 0.14);
      }
    </style>
  </head>
  <body>
    <div
      id="root"
      data-composition-id="main"
      data-start="0"
      data-duration="${totalSeconds}"
      data-width="1080"
      data-height="1920"
    >
      <div class="grid-bg"></div>
      <div class="progress-track">
        <div id="progress-fill" class="progress-fill"></div>
      </div>
      <div id="top-chrome" class="top-chrome">
        <div class="brand-chip">
          ${logoMarkup}
          <span class="brand-name">${escapeHtml(input.brand.name)}</span>
        </div>
      </div>
      ${scenesMarkup}
      ${audioMarkup}
    </div>
    <script>
      const tl = gsap.timeline({ paused: true });
      tl.to("#progress-fill", { scaleX: 1, duration: ${totalSeconds}, ease: "none" }, 0);
      ${gsapCalls}
      window.__timelines = window.__timelines || {};
      window.__timelines["main"] = tl;
      tl.seek(0);
    </script>
  </body>
</html>
`;
}

/**
 * Generates a hybrid 1080×1920 HyperFrames HTML composition that layers crisp
 * BrandForge typography, brand badge, and CTA over an optional AI B-roll clip.
 */
export function buildHyperframesAiBrollReelHtml(
  input: AiVideoReelInput,
  media?: ResolvedAiBrollMedia,
): string {
  const duration = input.durationSeconds;
  const primary = safeCssColor(input.primaryColour, "#18181B");
  const accent = safeCssColor(input.accentColour, "#EA5837");
  const clipSrc = media ? media.clipSrc : input.clipUrl;
  const overlayStyle = input.overlayStyle ?? "editorial";
  const isTikTokNative = overlayStyle !== "editorial";

  const words = input.headline.trim().split(/\s+/).filter(Boolean);
  const tiktokLines: string[] = [];
  let lineBuf = "";
  for (const word of words) {
    if (!lineBuf) lineBuf = word;
    else if ((lineBuf + " " + word).length <= 26) lineBuf += " " + word;
    else {
      tiktokLines.push(lineBuf);
      lineBuf = word;
    }
  }
  if (lineBuf) tiktokLines.push(lineBuf);

  const tiktokOverlayBlock =
    overlayStyle === "classic_outline"
      ? `<div id="reel-headline" class="tt-outline">${tiktokLines.map((l) => `<div>${escapeHtml(l)}</div>`).join("")}</div>`
      : overlayStyle === "white_box"
        ? `<div id="reel-headline" class="tt-white-box">${tiktokLines.map((l) => `<span>${escapeHtml(l)}</span>`).join("")}</div>`
        : `<div id="reel-headline" class="tt-subtitle">${tiktokLines.map((l) => `<div>${escapeHtml(l)}</div>`).join("")}</div>`;

  return `<!doctype html>
<html lang="en" data-resolution="portrait">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1080, height=1920" />
    <title>${escapeHtml(input.brandName)} — Reel</title>
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link
      href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
      rel="stylesheet"
    />
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
    <style>
      :root {
        --primary: ${primary};
        --accent: ${accent};
      }
      * { margin: 0; padding: 0; box-sizing: border-box; }
      html, body {
        width: 1080px;
        height: 1920px;
        overflow: hidden;
        background: var(--primary);
        font-family: "TikTok Sans", "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif;
      }
      #root {
        position: relative;
        width: 1080px;
        height: 1920px;
        overflow: hidden;
      }
      .bg-video {
        position: absolute;
        inset: 0;
        width: 1080px;
        height: 1920px;
        object-fit: cover;
        z-index: 1;
      }
      .scrim {
        position: absolute;
        inset: 0;
        background: ${
          isTikTokNative
            ? "linear-gradient(to bottom, rgba(0,0,0,0.22) 0%, rgba(0,0,0,0.12) 45%, rgba(0,0,0,0.42) 100%)"
            : "linear-gradient(to bottom, rgba(0, 0, 0, 0.42) 0%, rgba(0, 0, 0, 0.14) 40%, rgba(0, 0, 0, 0.78) 100%)"
        };
        z-index: 5;
      }
      .overlay {
        position: absolute;
        inset: 0;
        padding: ${isTikTokNative ? "260px 84px 320px 84px" : "170px 96px 380px 96px"};
        display: flex;
        flex-direction: column;
        justify-content: ${isTikTokNative ? "center" : "space-between"};
        align-items: ${isTikTokNative ? "center" : "stretch"};
        z-index: 10;
      }
      .brand-pill {
        align-self: flex-start;
        background: rgba(24, 24, 27, 0.75);
        border: 1px solid rgba(255, 255, 255, 0.2);
        color: #ffffff;
        font-size: 28px;
        font-weight: 600;
        padding: 12px 26px;
        border-radius: 999px;
      }
      .bottom-copy {
        display: flex;
        flex-direction: column;
        gap: 28px;
      }
      .headline {
        font-family: "Instrument Serif", Georgia, serif;
        font-size: 86px;
        line-height: 1.04;
        color: #ffffff;
        letter-spacing: -0.02em;
      }
      .cta {
        align-self: flex-start;
        background: var(--accent);
        color: #ffffff;
        font-size: 32px;
        font-weight: 600;
        padding: 22px 42px;
        border-radius: 16px;
      }
      .tt-outline {
        max-width: 860px;
        text-align: center;
        font-size: 56px;
        font-weight: 800;
        line-height: 1.22;
        letter-spacing: -0.015em;
        color: #ffffff;
        -webkit-text-stroke: 3.5px #111111;
        paint-order: stroke fill;
        text-shadow: 0 4px 18px rgba(0, 0, 0, 0.68);
      }
      .tt-white-box {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 10px;
        max-width: 860px;
      }
      .tt-white-box span {
        display: inline-block;
        background: #ffffff;
        color: #111111;
        padding: 12px 28px;
        border-radius: 16px;
        font-size: 50px;
        font-weight: 800;
        line-height: 1.18;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.32);
      }
      .tt-subtitle {
        max-width: 860px;
        background: rgba(15, 15, 18, 0.78);
        border: 2px solid rgba(255, 255, 255, 0.18);
        border-radius: 26px;
        padding: 30px 40px;
        text-align: center;
        color: #ffffff;
        font-size: 48px;
        font-weight: 700;
        line-height: 1.28;
      }
    </style>
  </head>
  <body>
    <div
      id="root"
      data-composition-id="main"
      data-start="0"
      data-duration="${duration}"
      data-width="1080"
      data-height="1920"
    >
      <video
        id="broll-clip"
        class="clip bg-video"
        src="${escapeHtml(clipSrc)}"
        data-start="0"
        data-duration="${duration}"
        data-track-index="0"
        muted
        playsinline
      ></video>
      <div class="scrim"></div>
      <section
        id="overlay-scene"
        class="clip overlay"
        data-start="0"
        data-duration="${duration}"
        data-track-index="1"
      >
        ${
          isTikTokNative
            ? tiktokOverlayBlock
            : `<div id="brand-pill" class="brand-pill">${escapeHtml(input.brandName)}</div>
        <div class="bottom-copy">
          <h1 id="reel-headline" class="headline">${escapeHtml(input.headline)}</h1>
          <div id="reel-cta" class="cta">${escapeHtml(input.callToAction)}</div>
        </div>`
        }
      </section>
    </div>
    <script>
      const tl = gsap.timeline({ paused: true });
      ${
        isTikTokNative
          ? `tl.fromTo("#reel-headline", { opacity: 0, y: 18, scale: 0.98 }, { opacity: 1, y: 0, scale: 1, duration: 0.32, ease: "power3.out" }, 0.12);`
          : `tl.fromTo("#brand-pill", { opacity: 0, y: -16 }, { opacity: 1, y: 0, duration: 0.35, ease: "power3.out" }, 0.1);
      tl.fromTo("#reel-headline", { opacity: 0, y: 28 }, { opacity: 1, y: 0, duration: 0.45, ease: "power3.out" }, 0.25);
      tl.fromTo("#reel-cta", { opacity: 0, y: 18, scale: 0.96 }, { opacity: 1, y: 0, scale: 1, duration: 0.38, ease: "back.out(1.4)" }, 0.5);`
      }
      window.__timelines = window.__timelines || {};
      window.__timelines["main"] = tl;
      tl.seek(0);
    </script>
  </body>
</html>
`;
}
