import type { StaticAdLayoutKey } from "./templates";

export type StaticAdHtmlInput = {
  layoutKey: StaticAdLayoutKey;
  aspectRatio: "4:5" | "9:16";
  brandName: string;
  badge: string;
  headline: string;
  subheadline: string;
  bullets: string[];
  cta: string;
  accentColor: string;
  primaryColor?: string;
  headingFont?: string | null;
  bodyFont?: string | null;
  tone?: string | null;
  photoDataUri?: string | null;
  tiktokFontUrl?: string | null;
};

const SYSTEM_OR_GENERIC_FONTS = new Set([
  "sans-serif",
  "serif",
  "monospace",
  "system-ui",
  "-apple-system",
  "blinkmacsystemfont",
  "segoe ui",
  "arial",
  "helvetica",
  "helvetica neue",
  "times new roman",
  "times",
  "georgia",
  "verdana",
  "tahoma",
  "trebuchet ms",
  "inherit",
  "initial",
  "unset",
  "auto",
]);

const SERIF_FONT_HINTS =
  /serif|garamond|playfair|lora|merriweather|baskerville|bodoni|caslon|didot|cormorant|crimson|fraunces|eb garamond|dm serif/i;

const BOLD_SANS_TONE_HINTS =
  /bold|cheeky|playful|energetic|fun|witty|loud|street|bar|cocktail|chicken|burger|pizza|bbq|fitness|gym|sport|tech|modern|vibrant|edgy/i;

function sanitizeGoogleFontName(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const first = raw
    .split(",")[0]
    ?.replace(/["']/g, "")
    .trim();
  if (!first || first.length < 2 || first.length > 48) return null;
  if (!/^[a-zA-Z0-9\s-]+$/.test(first)) return null;
  if (SYSTEM_OR_GENERIC_FONTS.has(first.toLowerCase())) return null;
  return first;
}

function resolveBrandTypography(input: {
  headingFont?: string | null;
  bodyFont?: string | null;
  tone?: string | null;
}): {
  headingFamily: string;
  headingWeight: number;
  headingSizeScale: number;
  bodyFamily: string;
  googleFontsHref: string;
} {
  const customHeading = sanitizeGoogleFontName(input.headingFont);
  const customBody = sanitizeGoogleFontName(input.bodyFont);
  const prefersBoldSans =
    !customHeading && BOLD_SANS_TONE_HINTS.test(input.tone ?? "");

  const headingName =
    customHeading ?? (prefersBoldSans ? "Syne" : "Instrument Serif");
  const bodyName = customBody ?? "Plus Jakarta Sans";

  const isSerifHeading = SERIF_FONT_HINTS.test(headingName);
  const headingWeight = isSerifHeading ? 400 : 800;
  // Bold geometric sans fonts are wider than Instrument Serif, so scale slightly down to avoid crowding.
  const headingSizeScale = isSerifHeading ? 1 : 0.82;

  const families = new Map<string, string>();
  const registerFamily = (name: string, isHeading: boolean) => {
    const encoded = name.trim().replace(/\s+/g, "+");
    if (name === "Instrument Serif") {
      families.set(name, "family=Instrument+Serif:ital@0;1");
    } else if (isHeading && !SERIF_FONT_HINTS.test(name)) {
      families.set(name, `family=${encoded}:wght@600;700;800`);
    } else {
      families.set(name, `family=${encoded}:wght@400;500;600;700`);
    }
  };
  registerFamily("Instrument Serif", true);
  registerFamily("Plus Jakarta Sans", false);
  registerFamily(headingName, true);
  registerFamily(bodyName, false);

  const googleFontsHref = `https://fonts.googleapis.com/css2?${Array.from(families.values()).join("&")}&display=swap`;

  return {
    headingFamily: isSerifHeading
      ? `'${headingName}', 'Instrument Serif', Georgia, serif`
      : `'${headingName}', 'Plus Jakarta Sans', -apple-system, sans-serif`,
    headingWeight,
    headingSizeScale,
    bodyFamily: `'${bodyName}', 'Plus Jakarta Sans', 'TikTok Sans', -apple-system, BlinkMacSystemFont, sans-serif`,
    googleFontsHref,
  };
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function safeHex(value: string | undefined, fallback: string): string {
  const trimmed = (value ?? "").trim();
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(trimmed)
    ? trimmed
    : fallback;
}

/**
 * Generates high-craft editorial 1080x1350 (4:5) or 1080x1920 (9:16) HTML/CSS
 * for BrandForge Studio Static Ad formats using real full-bleed studio photography.
 */
export function buildStaticAdHtml(input: StaticAdHtmlInput): string {
  const height = input.aspectRatio === "9:16" ? 1920 : 1350;
  const accent = safeHex(input.accentColor, "#EA5837");
  const primary = safeHex(input.primaryColor, "#18181B");
  const fontUrl = input.tiktokFontUrl?.trim() || "/fonts/TikTokSans.ttf";
  const heroPhoto = input.photoDataUri?.trim() || "/studio-previews/product-editorial.jpg";
  const typo = resolveBrandTypography({
    headingFont: input.headingFont,
    bodyFont: input.bodyFont,
    tone: input.tone,
  });

  const brand = escapeHtml(input.brandName.trim() || "Brand");
  const badge = escapeHtml(input.badge.trim().toUpperCase());
  const headline = escapeHtml(input.headline.trim());
  const subheadline = escapeHtml(input.subheadline.trim());
  const cta = escapeHtml(input.cta.trim());
  const bullets = input.bullets
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 3);

  let bodyMarkup = "";

  if (input.layoutKey === "product_callouts") {
    const callouts = (
      bullets.length
        ? bullets
        : ["Takes under 5 minutes", "Built for daily routines", "Zero bloated extras"]
    )
      .slice(0, 3)
      .map(
        (b, idx) => `
        <div style="display:flex;align-items:center;gap:18px;background:rgba(255,255,255,0.88);backdrop-filter:blur(18px);border:1.5px solid rgba(255,255,255,0.75);border-radius:18px;padding:18px 26px;box-shadow:0 12px 32px rgba(24,24,27,0.12);">
          <span style="width:36px;height:36px;border-radius:999px;background:${primary};color:#FFFFFF;display:flex;align-items:center;justify-content:center;font-size:18px;font-weight:700;flex-shrink:0;">0${idx + 1}</span>
          <span style="font-size:26px;font-weight:600;color:#18181B;letter-spacing:-0.01em;">${escapeHtml(b)}</span>
        </div>`,
      )
      .join("");

    bodyMarkup = `
      <div class="canvas" style="position:relative;color:#18181B;display:flex;flex-direction:column;justify-content:space-between;">
        <img src="${escapeHtml(heroPhoto)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;" />
        <div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(250,249,247,0.88) 0%,rgba(250,249,247,0.42) 28%,rgba(24,24,27,0.04) 55%,rgba(24,24,27,0.58) 100%);"></div>

        <!-- Top editorial masthead -->
        <div style="position:relative;z-index:2;padding:74px 74px 0;">
          <div style="display:flex;align-items:center;justify-content:space-between;">
            <span style="font-size:20px;font-weight:700;letter-spacing:0.16em;color:${accent};">${badge || "WHY PEOPLE SWITCH"}</span>
            <span style="font-size:24px;font-weight:700;letter-spacing:-0.02em;color:#18181B;">${brand}</span>
          </div>
          <h1 style="margin:26px 0 0;font-family:${typo.headingFamily};font-size:${Math.round(88 * typo.headingSizeScale)}px;line-height:0.98;letter-spacing:-0.02em;font-weight:${typo.headingWeight};color:#18181B;max-width:860px;">${headline}</h1>
        </div>

        <!-- Bottom floating glass callout stack -->
        <div style="position:relative;z-index:2;padding:0 64px 64px;display:flex;flex-direction:column;gap:14px;">
          ${callouts}
          ${
            cta
              ? `<div style="margin-top:12px;display:flex;align-items:center;justify-content:space-between;padding:0 8px;">
                  <span style="font-size:24px;font-weight:600;color:rgba(255,255,255,0.92);text-shadow:0 2px 10px rgba(0,0,0,0.4);">${brand}</span>
                  <span style="background:${accent};color:#FFFFFF;padding:16px 34px;border-radius:999px;font-size:24px;font-weight:700;box-shadow:0 10px 24px rgba(234,88,55,0.35);">${cta} →</span>
                </div>`
              : ""
          }
        </div>
      </div>`;
  } else if (input.layoutKey === "us_vs_them") {
    const usRows = (
      bullets.length
        ? bullets
        : ["Set up in minutes", "Consistent quality every time", "Honest, clear pricing"]
    )
      .map(
        (b) => `
        <div style="display:flex;align-items:center;gap:16px;padding:20px 22px;border-radius:16px;background:#FFFFFF;border:1.5px solid rgba(24,24,27,0.08);">
          <span style="width:32px;height:32px;border-radius:999px;background:${accent};color:#fff;display:flex;align-items:center;justify-content:center;font-size:18px;font-weight:800;flex-shrink:0;">✓</span>
          <span style="font-size:25px;line-height:1.3;font-weight:600;color:#18181B;">${escapeHtml(b)}</span>
        </div>`,
      )
      .join("");

    const themRows = [
      "Hours of manual guesswork",
      "Inconsistent, hit-or-miss results",
      "Bloated tools you barely use",
    ]
      .slice(0, Math.max(3, bullets.length))
      .map(
        (b) => `
        <div style="display:flex;align-items:center;gap:16px;padding:20px 22px;border-radius:16px;background:rgba(24,24,27,0.04);">
          <span style="width:32px;height:32px;border-radius:999px;background:#E4E4E7;color:#71717A;display:flex;align-items:center;justify-content:center;font-size:16px;font-weight:800;flex-shrink:0;">✕</span>
          <span style="font-size:24px;line-height:1.3;font-weight:500;color:#71717A;">${escapeHtml(b)}</span>
        </div>`,
      )
      .join("");

    bodyMarkup = `
      <div class="canvas" style="background:#FAF9F7;color:#18181B;padding:84px 72px;display:flex;flex-direction:column;">
        <div style="display:flex;align-items:center;justify-content:space-between;">
          <span style="font-size:20px;font-weight:700;letter-spacing:0.15em;color:${accent};">${badge || "SIDE BY SIDE"}</span>
          <span style="font-size:24px;font-weight:700;color:#52525B;">${brand}</span>
        </div>
        <h1 style="margin:30px 0 14px;font-family:${typo.headingFamily};font-size:${Math.round(84 * typo.headingSizeScale)}px;line-height:1.0;letter-spacing:-0.02em;font-weight:${typo.headingWeight};">${headline}</h1>
        ${subheadline ? `<p style="margin:0 0 42px;font-size:28px;line-height:1.4;color:#52525B;">${subheadline}</p>` : ""}
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:24px;flex:1;align-content:center;">
          <div style="background:#FFF3EF;border:2px solid ${accent};border-radius:26px;padding:28px;display:flex;flex-direction:column;gap:16px;">
            <div style="font-size:30px;font-weight:700;color:${accent};padding-bottom:10px;border-bottom:1.5px solid rgba(234,88,55,0.2);">${brand}</div>
            ${usRows}
          </div>
          <div style="background:#F3F1EC;border:1.5px solid rgba(24,24,27,0.08);border-radius:26px;padding:28px;display:flex;flex-direction:column;gap:16px;">
            <div style="font-size:30px;font-weight:600;color:#71717A;padding-bottom:10px;border-bottom:1.5px solid rgba(24,24,27,0.08);">The old way</div>
            ${themRows}
          </div>
        </div>
        ${
          cta
            ? `<div style="margin-top:40px;display:flex;justify-content:center;">
                <span style="background:${primary};color:#FFFFFF;padding:22px 48px;border-radius:999px;font-size:26px;font-weight:700;">${cta} →</span>
              </div>`
            : ""
        }
      </div>`;
  } else if (input.layoutKey === "review_card") {
    bodyMarkup = `
      <div class="canvas" style="position:relative;color:#18181B;display:flex;flex-direction:column;justify-content:space-between;padding:80px;">
        <img src="${escapeHtml(heroPhoto)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;" />
        <div style="position:absolute;inset:0;background:rgba(20,19,24,0.45);"></div>
        <div style="position:relative;z-index:2;display:flex;align-items:center;justify-content:space-between;color:#FFFFFF;">
          <span style="font-size:20px;font-weight:700;letter-spacing:0.15em;">${badge || "CUSTOMER NOTE"}</span>
          <span style="font-size:32px;letter-spacing:6px;color:#FBBF24;">★★★★★</span>
        </div>
        <div style="position:relative;z-index:2;background:rgba(255,255,255,0.94);backdrop-filter:blur(20px);border-radius:30px;padding:58px 54px;box-shadow:0 28px 68px rgba(0,0,0,0.28);">
          <h1 style="margin:0;font-family:${typo.headingFamily};font-size:${Math.round(74 * typo.headingSizeScale)}px;line-height:1.12;font-weight:${typo.headingWeight};color:#18181B;">${headline}</h1>
          ${subheadline ? `<p style="margin:32px 0 0;font-size:26px;line-height:1.45;color:#52525B;font-weight:500;">— ${subheadline}</p>` : ""}
        </div>
        <div style="position:relative;z-index:2;display:flex;align-items:center;justify-content:space-between;color:#FFFFFF;">
          <span style="font-size:28px;font-weight:700;">${brand}</span>
          ${
            cta
              ? `<span style="background:${accent};color:#FFFFFF;padding:18px 36px;border-radius:999px;font-size:24px;font-weight:700;">${cta} →</span>`
              : ""
          }
        </div>
      </div>`;
  } else {
    // bold_offer — clean, organic full-bleed editorial Instagram post
    // Uses the brand's own typography and accent colour (no duplicate brand names or fake CTA buttons)
    bodyMarkup = `
      <div class="canvas" style="position:relative;color:#FFFFFF;padding:72px 76px 84px;display:flex;flex-direction:column;justify-content:space-between;">
        <img src="${escapeHtml(heroPhoto)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;" />
        <div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(18,17,20,0.34) 0%,rgba(18,17,20,0.06) 38%,rgba(18,17,20,0.22) 60%,rgba(18,17,20,0.84) 100%);"></div>
        <div style="position:relative;z-index:2;display:flex;align-items:center;justify-content:space-between;">
          <span style="display:inline-flex;align-items:center;gap:12px;font-size:20px;font-weight:700;letter-spacing:0.16em;color:rgba(255,255,255,0.94);text-shadow:0 2px 12px rgba(0,0,0,0.35);">
            <span style="width:10px;height:10px;border-radius:999px;background:${accent};box-shadow:0 0 0 3px rgba(255,255,255,0.25);"></span>
            ${badge || brand.toUpperCase()}
          </span>
          ${badge ? `<span style="font-size:22px;font-weight:600;letter-spacing:-0.01em;color:rgba(255,255,255,0.84);text-shadow:0 2px 12px rgba(0,0,0,0.35);">${brand}</span>` : ""}
        </div>
        <div style="position:relative;z-index:2;margin-top:auto;">
          <div style="width:56px;height:4px;border-radius:999px;background:${accent};margin-bottom:22px;"></div>
          <h1 style="margin:0;font-family:${typo.headingFamily};font-size:${Math.round(108 * typo.headingSizeScale)}px;line-height:0.96;letter-spacing:-0.02em;font-weight:${typo.headingWeight};text-shadow:0 4px 24px rgba(0,0,0,0.28);">${headline}</h1>
          ${subheadline ? `<p style="margin:24px 0 0;font-size:30px;line-height:1.42;color:rgba(255,255,255,0.88);max-width:820px;text-shadow:0 2px 14px rgba(0,0,0,0.35);">${subheadline}</p>` : ""}
        </div>
      </div>`;
  }

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1080, height=${height}" />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="${typo.googleFontsHref}" rel="stylesheet" />
    <style>
      @font-face {
        font-family: "TikTok Sans";
        src: url("${fontUrl}") format("truetype");
        font-weight: 400 900;
        font-style: normal;
        font-display: swap;
      }
      * { box-sizing: border-box; }
      html, body {
        margin: 0;
        padding: 0;
        width: 1080px;
        height: ${height}px;
        overflow: hidden;
        font-family: ${typo.bodyFamily};
        -webkit-font-smoothing: antialiased;
      }
      .canvas {
        width: 1080px;
        height: ${height}px;
        overflow: hidden;
      }
    </style>
  </head>
  <body>
    ${bodyMarkup}
  </body>
</html>`;
}
