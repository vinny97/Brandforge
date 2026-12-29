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
    customHeading ?? (prefersBoldSans ? "Plus Jakarta Sans" : "Instrument Serif");
  const bodyName = customBody ?? "Plus Jakarta Sans";

  const isSerifHeading = SERIF_FONT_HINTS.test(headingName);
  const headingWeight = isSerifHeading ? 400 : 800;
  // Geometric sans fonts are slightly wider than Instrument Serif, so scale slightly down to avoid crowding.
  const headingSizeScale = isSerifHeading ? 1 : 0.86;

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
  } else if (input.layoutKey === "gallery_frame") {
    // Framed Gallery Print — warm paper mat + crisp inset rounded photo + refined editorial typography below.
    // Ideal for cafés, florists, bakeries, boutiques, and lifestyle brands.
    const DEFAULT_HEX = new Set(["#EA5837", "#C45A2D", "#6F4E37", "#18181B"]);
    const hasCustomPrimary = !DEFAULT_HEX.has(primary.toUpperCase());
    const surfaceBg = "#FAF8F4";
    const headlineLen = input.headline.trim().length;
    const basePx = headlineLen <= 20 ? 78 : headlineLen <= 36 ? 66 : 54;
    const finalPx = Math.round(basePx * typo.headingSizeScale);

    bodyMarkup = `
      <div class="canvas" style="position:relative;background:${surfaceBg};color:#18181B;padding:56px 56px 64px;display:flex;flex-direction:column;justify-content:space-between;">
        <div style="position:relative;flex:1;border-radius:26px;overflow:hidden;box-shadow:0 24px 60px rgba(24,24,27,0.12);border:1px solid rgba(24,24,27,0.06);">
          <img src="${escapeHtml(heroPhoto)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;" />
        </div>
        <div style="padding:36px 8px 0;display:flex;flex-direction:column;gap:14px;">
          <h1 style="margin:0;font-family:${typo.headingFamily};font-size:${finalPx}px;line-height:1.04;letter-spacing:-0.025em;font-weight:${typo.headingWeight};color:${hasCustomPrimary ? primary : "#18181B"};">${headline}</h1>
          ${subheadline ? `<p style="margin:0;font-size:26px;line-height:1.45;color:#52525B;max-width:880px;">${subheadline}</p>` : ""}
        </div>
      </div>`;
  } else if (input.layoutKey === "editorial_split") {
    // Split Editorial 62/38 — full-width photo on top + rich dark/brand-coloured editorial panel below.
    // Ideal for salons, fitness studios, restaurants, and cocktail bars.
    const DEFAULT_HEX = new Set(["#6F4E37", "#C45A2D", "#EA5837"]);
    const panelBg = !DEFAULT_HEX.has(primary.toUpperCase()) ? primary : "#18181B";
    const headlineLen = input.headline.trim().length;
    const basePx = headlineLen <= 20 ? 84 : headlineLen <= 36 ? 70 : 58;
    const finalPx = Math.round(basePx * typo.headingSizeScale);

    bodyMarkup = `
      <div class="canvas" style="position:relative;background:${panelBg};color:#FFFFFF;display:flex;flex-direction:column;">
        <div style="position:relative;height:${Math.round(height * 0.62)}px;width:100%;overflow:hidden;">
          <img src="${escapeHtml(heroPhoto)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;" />
          <div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,0) 72%,${panelBg} 100%);"></div>
        </div>
        <div style="flex:1;padding:28px 72px 68px;display:flex;flex-direction:column;justify-content:center;gap:18px;">
          <h1 style="margin:0;font-family:${typo.headingFamily};font-size:${finalPx}px;line-height:1.02;letter-spacing:-0.025em;font-weight:${typo.headingWeight};color:#FFFFFF;">${headline}</h1>
          ${subheadline ? `<p style="margin:0;font-size:27px;line-height:1.42;color:rgba(255,255,255,0.82);max-width:860px;">${subheadline}</p>` : ""}
        </div>
      </div>`;
  } else if (input.layoutKey === "magazine_top") {
    // Top-Masthead Magazine Cover — crisp typography anchored at top over a soft top scrim,
    // leaving the hero dish/product completely unobstructed across the lower 70%.
    const headlineLen = input.headline.trim().length;
    const basePx = headlineLen <= 18 ? 94 : headlineLen <= 32 ? 78 : 64;
    const finalPx = Math.round(basePx * typo.headingSizeScale);

    bodyMarkup = `
      <div class="canvas" style="position:relative;color:#FFFFFF;padding:84px 76px 72px;display:flex;flex-direction:column;justify-content:flex-start;">
        <img src="${escapeHtml(heroPhoto)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;" />
        <div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(18,17,20,0.82) 0%,rgba(18,17,20,0.42) 32%,rgba(18,17,20,0.04) 58%,rgba(18,17,20,0.12) 100%);"></div>
        <div style="position:relative;z-index:2;max-width:900px;">
          <h1 style="margin:0;font-family:${typo.headingFamily};font-size:${finalPx}px;line-height:1.02;letter-spacing:-0.025em;font-weight:${typo.headingWeight};text-shadow:0 4px 28px rgba(0,0,0,0.34);">${headline}</h1>
          ${subheadline ? `<p style="margin:20px 0 0;font-size:27px;line-height:1.42;color:rgba(255,255,255,0.9);max-width:780px;text-shadow:0 2px 14px rgba(0,0,0,0.35);">${subheadline}</p>` : ""}
        </div>
      </div>`;
  } else if (input.layoutKey === "frosted_feature") {
    // Floating Frosted Glass Card — full-bleed photo with a clean, high-contrast frosted card
    // anchored near the bottom holding headline + subtitle (or up to 2 crisp highlights).
    const headlineLen = input.headline.trim().length;
    const basePx = headlineLen <= 20 ? 74 : headlineLen <= 36 ? 62 : 52;
    const finalPx = Math.round(basePx * typo.headingSizeScale);

    bodyMarkup = `
      <div class="canvas" style="position:relative;color:#18181B;padding:56px;display:flex;flex-direction:column;justify-content:flex-end;">
        <img src="${escapeHtml(heroPhoto)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;" />
        <div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(18,17,20,0.04) 0%,rgba(18,17,20,0.22) 100%);"></div>
        <div style="position:relative;z-index:2;background:rgba(250,249,247,0.90);backdrop-filter:blur(22px);border:1.5px solid rgba(255,255,255,0.85);border-radius:28px;padding:44px 48px;box-shadow:0 24px 64px rgba(18,17,20,0.24);">
          <h1 style="margin:0;font-family:${typo.headingFamily};font-size:${finalPx}px;line-height:1.05;letter-spacing:-0.025em;font-weight:${typo.headingWeight};color:#18181B;">${headline}</h1>
          ${subheadline ? `<p style="margin:18px 0 0;font-size:26px;line-height:1.45;color:#3F3F46;">${subheadline}</p>` : ""}
        </div>
      </div>`;
  } else if (input.layoutKey === "center_statement") {
    // Center Statement — full-bleed photo with soft center vignette & centered editorial headline.
    const headlineLen = input.headline.trim().length;
    const basePx = headlineLen <= 18 ? 92 : headlineLen <= 32 ? 76 : 62;
    const finalPx = Math.round(basePx * typo.headingSizeScale);

    bodyMarkup = `
      <div class="canvas" style="position:relative;color:#FFFFFF;padding:88px 80px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;">
        <img src="${escapeHtml(heroPhoto)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;" />
        <div style="position:absolute;inset:0;background:radial-gradient(circle at 50% 50%, rgba(16,16,20,0.62) 0%, rgba(16,16,20,0.28) 58%, rgba(16,16,20,0.48) 100%);"></div>
        <div style="position:relative;z-index:2;max-width:860px;">
          <h1 style="margin:0;font-family:${typo.headingFamily};font-size:${finalPx}px;line-height:1.04;letter-spacing:-0.025em;font-weight:${typo.headingWeight};text-shadow:0 6px 32px rgba(0,0,0,0.45);">${headline}</h1>
          ${subheadline ? `<p style="margin:24px auto 0;font-size:28px;line-height:1.42;color:rgba(255,255,255,0.92);max-width:740px;text-shadow:0 2px 16px rgba(0,0,0,0.4);">${subheadline}</p>` : ""}
        </div>
      </div>`;
  } else if (input.layoutKey === "polaroid_memory") {
    // Polaroid Print — classic warm matte card framing the real photo with clean editorial caption below.
    const headlineLen = input.headline.trim().length;
    const basePx = headlineLen <= 22 ? 68 : headlineLen <= 38 ? 56 : 48;
    const finalPx = Math.round(basePx * typo.headingSizeScale);

    bodyMarkup = `
      <div class="canvas" style="position:relative;background:#EFECE6;color:#18181B;padding:58px;display:flex;align-items:center;justify-content:center;">
        <div style="width:100%;height:100%;background:#FFFFFF;border-radius:16px;padding:38px 38px 56px;box-shadow:0 28px 70px rgba(24,24,27,0.14);display:flex;flex-direction:column;justify-content:space-between;">
          <div style="position:relative;flex:1;border-radius:8px;overflow:hidden;">
            <img src="${escapeHtml(heroPhoto)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;" />
          </div>
          <div style="padding:34px 8px 0;text-align:center;">
            <h1 style="margin:0;font-family:${typo.headingFamily};font-size:${finalPx}px;line-height:1.08;letter-spacing:-0.02em;font-weight:${typo.headingWeight};color:#18181B;">${headline}</h1>
            ${subheadline ? `<p style="margin:12px auto 0;font-size:24px;line-height:1.42;color:#52525B;max-width:760px;">${subheadline}</p>` : ""}
          </div>
        </div>
      </div>`;
  } else if (input.layoutKey === "arch_window") {
    // Arch Window — soft cream canvas with an arched top photo window & centered typography below.
    const DEFAULT_HEX = new Set(["#EA5837", "#C45A2D", "#6F4E37", "#18181B"]);
    const headingCol = !DEFAULT_HEX.has(primary.toUpperCase()) ? primary : "#18181B";
    const headlineLen = input.headline.trim().length;
    const basePx = headlineLen <= 22 ? 72 : headlineLen <= 38 ? 60 : 50;
    const finalPx = Math.round(basePx * typo.headingSizeScale);

    bodyMarkup = `
      <div class="canvas" style="position:relative;background:#FAF6F0;color:#18181B;padding:64px 72px 68px;display:flex;flex-direction:column;justify-content:space-between;align-items:center;text-align:center;">
        <div style="position:relative;width:100%;flex:1;border-radius:460px 460px 24px 24px;overflow:hidden;box-shadow:0 24px 56px rgba(24,24,27,0.12);">
          <img src="${escapeHtml(heroPhoto)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;" />
        </div>
        <div style="padding-top:38px;max-width:860px;">
          <h1 style="margin:0;font-family:${typo.headingFamily};font-size:${finalPx}px;line-height:1.05;letter-spacing:-0.02em;font-weight:${typo.headingWeight};color:${headingCol};">${headline}</h1>
          ${subheadline ? `<p style="margin:14px auto 0;font-size:25px;line-height:1.45;color:#52525B;max-width:760px;">${subheadline}</p>` : ""}
        </div>
      </div>`;
  } else if (input.layoutKey === "minimal_border") {
    // Fine Border — full-bleed photo with a subtle hairline inset border and crisp lower-left headline.
    const headlineLen = input.headline.trim().length;
    const basePx = headlineLen <= 18 ? 86 : headlineLen <= 34 ? 72 : 58;
    const finalPx = Math.round(basePx * typo.headingSizeScale);

    bodyMarkup = `
      <div class="canvas" style="position:relative;color:#FFFFFF;padding:44px;display:flex;">
        <img src="${escapeHtml(heroPhoto)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;" />
        <div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(15,15,18,0.08) 0%,rgba(15,15,18,0.15) 50%,rgba(15,15,18,0.82) 100%);"></div>
        <div style="position:relative;z-index:2;flex:1;border:1.5px solid rgba(255,255,255,0.45);border-radius:14px;padding:56px 52px;display:flex;flex-direction:column;justify-content:flex-end;">
          <h1 style="margin:0;font-family:${typo.headingFamily};font-size:${finalPx}px;line-height:1.03;letter-spacing:-0.025em;font-weight:${typo.headingWeight};text-shadow:0 4px 24px rgba(0,0,0,0.4);max-width:840px;">${headline}</h1>
          ${subheadline ? `<p style="margin:18px 0 0;font-size:26px;line-height:1.42;color:rgba(255,255,255,0.88);max-width:760px;">${subheadline}</p>` : ""}
        </div>
      </div>`;
  } else if (input.layoutKey === "photo_whisper") {
    // Photo Whisper — 90% unobstructed photo + single ultra-clean floating translucent pill at bottom center.
    const headlineLen = input.headline.trim().length;
    const basePx = headlineLen <= 22 ? 52 : headlineLen <= 38 ? 44 : 38;
    const finalPx = Math.round(basePx * typo.headingSizeScale);

    bodyMarkup = `
      <div class="canvas" style="position:relative;padding:52px;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;">
        <img src="${escapeHtml(heroPhoto)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;" />
        <div style="position:relative;z-index:2;background:rgba(255,255,255,0.92);backdrop-filter:blur(18px);border-radius:999px;padding:22px 46px;box-shadow:0 18px 44px rgba(15,15,20,0.22);max-width:920px;text-align:center;">
          <h1 style="margin:0;font-family:${typo.headingFamily};font-size:${finalPx}px;line-height:1.12;letter-spacing:-0.02em;font-weight:${typo.headingWeight};color:#18181B;">${headline}</h1>
        </div>
      </div>`;
  } else if (input.layoutKey === "side_by_side") {
    // Left/Right Split — 48% brand-coloured editorial typography panel on left, 52% crisp photo on right.
    const DEFAULT_HEX = new Set(["#6F4E37", "#C45A2D", "#EA5837"]);
    const panelBg = !DEFAULT_HEX.has(primary.toUpperCase()) ? primary : "#18181B";
    const headlineLen = input.headline.trim().length;
    const basePx = headlineLen <= 18 ? 72 : headlineLen <= 32 ? 60 : 50;
    const finalPx = Math.round(basePx * typo.headingSizeScale);

    bodyMarkup = `
      <div class="canvas" style="position:relative;display:flex;flex-direction:row;background:${panelBg};color:#FFFFFF;">
        <div style="width:48%;padding:72px 48px 72px 60px;display:flex;flex-direction:column;justify-content:center;gap:22px;">
          <div style="width:44px;height:4px;border-radius:999px;background:${accent};"></div>
          <h1 style="margin:0;font-family:${typo.headingFamily};font-size:${finalPx}px;line-height:1.05;letter-spacing:-0.025em;font-weight:${typo.headingWeight};color:#FFFFFF;">${headline}</h1>
          ${subheadline ? `<p style="margin:0;font-size:24px;line-height:1.45;color:rgba(255,255,255,0.82);">${subheadline}</p>` : ""}
        </div>
        <div style="position:relative;width:52%;height:100%;overflow:hidden;">
          <img src="${escapeHtml(heroPhoto)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;" />
        </div>
      </div>`;
  } else if (input.layoutKey === "bottom_band") {
    // Clean Bottom Band — edge-to-edge photo over top 74% + crisp solid white typography strip across bottom.
    const DEFAULT_HEX = new Set(["#EA5837", "#C45A2D", "#6F4E37", "#18181B"]);
    const headingCol = !DEFAULT_HEX.has(primary.toUpperCase()) ? primary : "#18181B";
    const headlineLen = input.headline.trim().length;
    const basePx = headlineLen <= 22 ? 72 : headlineLen <= 38 ? 60 : 50;
    const finalPx = Math.round(basePx * typo.headingSizeScale);

    bodyMarkup = `
      <div class="canvas" style="position:relative;background:#FFFFFF;color:#18181B;display:flex;flex-direction:column;">
        <div style="position:relative;height:${Math.round(height * 0.72)}px;width:100%;overflow:hidden;">
          <img src="${escapeHtml(heroPhoto)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;" />
        </div>
        <div style="flex:1;padding:34px 68px 44px;display:flex;flex-direction:column;justify-content:center;gap:12px;border-top:4px solid ${accent};">
          <h1 style="margin:0;font-family:${typo.headingFamily};font-size:${finalPx}px;line-height:1.06;letter-spacing:-0.025em;font-weight:${typo.headingWeight};color:${headingCol};">${headline}</h1>
          ${subheadline ? `<p style="margin:0;font-size:25px;line-height:1.4;color:#52525B;max-width:900px;">${subheadline}</p>` : ""}
        </div>
      </div>`;
  } else if (input.layoutKey === "corner_ribbon") {
    // Minimal Corner Frame — rich brand canvas + bold top-left headline + inset rounded photo below.
    const DEFAULT_HEX = new Set(["#6F4E37", "#C45A2D", "#EA5837"]);
    const bg = !DEFAULT_HEX.has(primary.toUpperCase()) ? primary : "#141418";
    const headlineLen = input.headline.trim().length;
    const basePx = headlineLen <= 20 ? 78 : headlineLen <= 36 ? 66 : 54;
    const finalPx = Math.round(basePx * typo.headingSizeScale);

    bodyMarkup = `
      <div class="canvas" style="position:relative;background:${bg};color:#FFFFFF;padding:64px 60px 56px;display:flex;flex-direction:column;gap:34px;">
        <div style="display:flex;flex-direction:column;gap:14px;">
          <h1 style="margin:0;font-family:${typo.headingFamily};font-size:${finalPx}px;line-height:1.04;letter-spacing:-0.025em;font-weight:${typo.headingWeight};color:#FFFFFF;">${headline}</h1>
          ${subheadline ? `<p style="margin:0;font-size:25px;line-height:1.42;color:rgba(255,255,255,0.8);max-width:880px;">${subheadline}</p>` : ""}
        </div>
        <div style="position:relative;flex:1;border-radius:26px;overflow:hidden;box-shadow:0 24px 64px rgba(0,0,0,0.34);">
          <img src="${escapeHtml(heroPhoto)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;" />
        </div>
      </div>`;
  } else if (input.layoutKey === "duotone_poster") {
    // Editorial Poster — crisp light top display typography + rounded full-width photo below.
    const DEFAULT_HEX = new Set(["#EA5837", "#C45A2D", "#6F4E37", "#18181B"]);
    const headingCol = !DEFAULT_HEX.has(primary.toUpperCase()) ? primary : "#18181B";
    const headlineLen = input.headline.trim().length;
    const basePx = headlineLen <= 20 ? 84 : headlineLen <= 36 ? 70 : 58;
    const finalPx = Math.round(basePx * typo.headingSizeScale);

    bodyMarkup = `
      <div class="canvas" style="position:relative;background:#FFFFFF;color:#18181B;padding:64px 56px 56px;display:flex;flex-direction:column;gap:36px;">
        <div>
          <h1 style="margin:0;font-family:${typo.headingFamily};font-size:${finalPx}px;line-height:1.02;letter-spacing:-0.03em;font-weight:${typo.headingWeight};color:${headingCol};">${headline}</h1>
          ${subheadline ? `<p style="margin:16px 0 0;font-size:26px;line-height:1.42;color:#52525B;max-width:880px;">${subheadline}</p>` : ""}
        </div>
        <div style="position:relative;flex:1;border-radius:24px;overflow:hidden;box-shadow:0 20px 52px rgba(24,24,27,0.12);">
          <img src="${escapeHtml(heroPhoto)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;" />
        </div>
      </div>`;
  } else if (input.layoutKey === "dark_luxe_card") {
    // Dark Luxe — obsidian canvas + thin accent rule + crisp white headline + framed photo inset.
    const headlineLen = input.headline.trim().length;
    const basePx = headlineLen <= 20 ? 78 : headlineLen <= 36 ? 66 : 54;
    const finalPx = Math.round(basePx * typo.headingSizeScale);

    bodyMarkup = `
      <div class="canvas" style="position:relative;background:#0E0E12;color:#FFFFFF;padding:68px 64px 60px;display:flex;flex-direction:column;justify-content:space-between;gap:36px;">
        <div style="display:flex;flex-direction:column;gap:18px;">
          <div style="width:52px;height:3px;border-radius:999px;background:${accent};"></div>
          <h1 style="margin:0;font-family:${typo.headingFamily};font-size:${finalPx}px;line-height:1.04;letter-spacing:-0.025em;font-weight:${typo.headingWeight};color:#FFFFFF;">${headline}</h1>
          ${subheadline ? `<p style="margin:0;font-size:25px;line-height:1.45;color:rgba(255,255,255,0.74);max-width:860px;">${subheadline}</p>` : ""}
        </div>
        <div style="position:relative;flex:1;border-radius:22px;overflow:hidden;border:1px solid rgba(255,255,255,0.12);">
          <img src="${escapeHtml(heroPhoto)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;" />
        </div>
      </div>`;
  } else if (input.layoutKey === "quote_spotlight") {
    // Quote Spotlight — atmospheric softly blurred photo backdrop + crisp centered editorial card.
    const headlineLen = input.headline.trim().length;
    const basePx = headlineLen <= 24 ? 64 : headlineLen <= 44 ? 54 : 46;
    const finalPx = Math.round(basePx * typo.headingSizeScale);

    bodyMarkup = `
      <div class="canvas" style="position:relative;padding:72px;display:flex;align-items:center;justify-content:center;">
        <img src="${escapeHtml(heroPhoto)}" alt="" style="position:absolute;inset:-24px;width:calc(100% + 48px);height:calc(100% + 48px);object-fit:cover;filter:blur(18px) brightness(0.62);" />
        <div style="position:relative;z-index:2;width:100%;background:rgba(255,255,255,0.95);border-radius:30px;padding:64px 60px;box-shadow:0 32px 80px rgba(0,0,0,0.34);text-align:center;">
          <div style="font-size:74px;line-height:0.8;color:${accent};font-family:Georgia,serif;margin-bottom:18px;">“</div>
          <h1 style="margin:0;font-family:${typo.headingFamily};font-size:${finalPx}px;line-height:1.12;letter-spacing:-0.02em;font-weight:${typo.headingWeight};color:#18181B;">${headline}</h1>
          ${subheadline ? `<p style="margin:24px auto 0;font-size:25px;line-height:1.48;color:#52525B;max-width:740px;">${subheadline}</p>` : ""}
        </div>
      </div>`;
  } else if (input.layoutKey === "stat_callout") {
    // Big Headline Card — ideal for X & LinkedIn: crisp minimal card with oversized focal headline + rounded photo strip.
    const DEFAULT_HEX = new Set(["#EA5837", "#C45A2D", "#6F4E37", "#18181B"]);
    const headingCol = !DEFAULT_HEX.has(primary.toUpperCase()) ? primary : "#111827";
    const headlineLen = input.headline.trim().length;
    const basePx = headlineLen <= 20 ? 86 : headlineLen <= 38 ? 70 : 58;
    const finalPx = Math.round(basePx * typo.headingSizeScale);

    bodyMarkup = `
      <div class="canvas" style="position:relative;background:#F8FAFC;color:#111827;padding:72px 68px 60px;display:flex;flex-direction:column;justify-content:space-between;gap:36px;">
        <div style="display:flex;flex-direction:column;gap:20px;">
          <div style="display:inline-flex;align-items:center;gap:10px;font-size:20px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${accent};">
            <span style="width:10px;height:10px;border-radius:999px;background:${accent};display:inline-block;"></span>
            <span>${escapeHtml(input.brandName)}</span>
          </div>
          <h1 style="margin:0;font-family:${typo.headingFamily};font-size:${finalPx}px;line-height:1.04;letter-spacing:-0.03em;font-weight:${typo.headingWeight};color:${headingCol};">${headline}</h1>
          ${subheadline ? `<p style="margin:0;font-size:27px;line-height:1.45;color:#475569;max-width:880px;">${subheadline}</p>` : ""}
        </div>
        <div style="position:relative;height:${Math.round(height * 0.44)}px;border-radius:24px;overflow:hidden;border:1px solid rgba(15,23,42,0.08);box-shadow:0 20px 48px rgba(15,23,42,0.10);">
          <img src="${escapeHtml(heroPhoto)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;" />
        </div>
      </div>`;
  } else if (input.layoutKey === "checklist_clean") {
    // Clean Value Stack — photo backdrop + crisp floating card with headline and up to 3 concise highlights (LinkedIn / B2B).
    const bullets = (input.bullets ?? [])
      .map((b) => b.trim())
      .filter(Boolean)
      .slice(0, 3);
    const headlineLen = input.headline.trim().length;
    const basePx = headlineLen <= 22 ? 68 : headlineLen <= 38 ? 58 : 48;
    const finalPx = Math.round(basePx * typo.headingSizeScale);

    bodyMarkup = `
      <div class="canvas" style="position:relative;padding:60px;display:flex;flex-direction:column;justify-content:flex-end;">
        <img src="${escapeHtml(heroPhoto)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;" />
        <div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(15,23,42,0.10) 0%,rgba(15,23,42,0.45) 100%);"></div>
        <div style="position:relative;z-index:2;background:rgba(255,255,255,0.95);border-radius:28px;padding:48px 52px;box-shadow:0 28px 68px rgba(15,23,42,0.24);">
          <h1 style="margin:0;font-family:${typo.headingFamily};font-size:${finalPx}px;line-height:1.06;letter-spacing:-0.025em;font-weight:${typo.headingWeight};color:#111827;">${headline}</h1>
          ${
            bullets.length > 0
              ? `<div style="margin-top:26px;display:flex;flex-direction:column;gap:14px;">
                  ${bullets
                    .map(
                      (b: string) => `
                    <div style="display:flex;align-items:center;gap:14px;font-size:24px;font-weight:600;color:#334155;">
                      <span style="width:26px;height:26px;border-radius:999px;background:${accent};color:#FFFFFF;display:inline-flex;align-items:center;justify-content:center;font-size:15px;flex-shrink:0;">✓</span>
                      <span>${escapeHtml(b)}</span>
                    </div>`,
                    )
                    .join("")}
                </div>`
              : subheadline
                ? `<p style="margin:18px 0 0;font-size:25px;line-height:1.45;color:#475569;">${subheadline}</p>`
                : ""
          }
        </div>
      </div>`;
  } else if (input.layoutKey === "spotlight_circle") {
    // Circular Focus — clean minimal canvas + centered circular framed photo + crisp typography below.
    const DEFAULT_HEX = new Set(["#EA5837", "#C45A2D", "#6F4E37", "#18181B"]);
    const headingCol = !DEFAULT_HEX.has(primary.toUpperCase()) ? primary : "#18181B";
    const headlineLen = input.headline.trim().length;
    const basePx = headlineLen <= 22 ? 72 : headlineLen <= 38 ? 60 : 50;
    const finalPx = Math.round(basePx * typo.headingSizeScale);

    bodyMarkup = `
      <div class="canvas" style="position:relative;background:#FAF8F5;color:#18181B;padding:72px 68px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:44px;">
        <div style="position:relative;width:620px;height:620px;border-radius:999px;overflow:hidden;box-shadow:0 28px 70px rgba(24,24,27,0.16);border:10px solid #FFFFFF;">
          <img src="${escapeHtml(heroPhoto)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;" />
        </div>
        <div style="max-width:860px;">
          <h1 style="margin:0;font-family:${typo.headingFamily};font-size:${finalPx}px;line-height:1.06;letter-spacing:-0.025em;font-weight:${typo.headingWeight};color:${headingCol};">${headline}</h1>
          ${subheadline ? `<p style="margin:16px auto 0;font-size:25px;line-height:1.44;color:#52525B;max-width:760px;">${subheadline}</p>` : ""}
        </div>
      </div>`;
  } else if (input.layoutKey === "gradient_edge") {
    // Brand Edge Wash — full-bleed photo + refined left-to-right dark wash + crisp left-aligned headline.
    const headlineLen = input.headline.trim().length;
    const basePx = headlineLen <= 18 ? 88 : headlineLen <= 32 ? 74 : 60;
    const finalPx = Math.round(basePx * typo.headingSizeScale);

    bodyMarkup = `
      <div class="canvas" style="position:relative;color:#FFFFFF;padding:84px 72px;display:flex;flex-direction:column;justify-content:center;">
        <img src="${escapeHtml(heroPhoto)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;" />
        <div style="position:absolute;inset:0;background:linear-gradient(95deg,rgba(14,14,18,0.88) 0%,rgba(14,14,18,0.62) 45%,rgba(14,14,18,0.12) 78%,rgba(14,14,18,0.04) 100%);"></div>
        <div style="position:relative;z-index:2;max-width:680px;">
          <h1 style="margin:0;font-family:${typo.headingFamily};font-size:${finalPx}px;line-height:1.03;letter-spacing:-0.025em;font-weight:${typo.headingWeight};text-shadow:0 4px 24px rgba(0,0,0,0.38);">${headline}</h1>
          ${subheadline ? `<p style="margin:22px 0 0;font-size:27px;line-height:1.44;color:rgba(255,255,255,0.88);max-width:600px;">${subheadline}</p>` : ""}
        </div>
      </div>`;
  } else {
    // bold_offer — clean, organic full-bleed editorial Instagram post.
    // No top-left category pill or top-right brand name chrome (the brand's IG handle already sits above the post).
    const DEFAULT_ACCENTS = new Set(["#EA5837", "#C45A2D", "#6F4E37"]);
    const hasCustomBrandAccent = !DEFAULT_ACCENTS.has(accent.toUpperCase());
    const headlineLen = input.headline.trim().length;
    const baseHeadlinePx = headlineLen <= 18 ? 96 : headlineLen <= 32 ? 80 : 66;
    const finalHeadlinePx = Math.round(baseHeadlinePx * typo.headingSizeScale);

    bodyMarkup = `
      <div class="canvas" style="position:relative;color:#FFFFFF;padding:84px 76px 88px;display:flex;flex-direction:column;justify-content:flex-end;">
        <img src="${escapeHtml(heroPhoto)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;" />
        <div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(18,17,20,0.06) 0%,rgba(18,17,20,0.02) 44%,rgba(18,17,20,0.34) 68%,rgba(18,17,20,0.86) 100%);"></div>
        <div style="position:relative;z-index:2;margin-top:auto;">
          ${hasCustomBrandAccent ? `<div style="width:40px;height:3px;border-radius:999px;background:${accent};margin-bottom:20px;"></div>` : ""}
          <h1 style="margin:0;font-family:${typo.headingFamily};font-size:${finalHeadlinePx}px;line-height:1.02;letter-spacing:-0.025em;font-weight:${typo.headingWeight};text-shadow:0 4px 28px rgba(0,0,0,0.38);max-width:880px;">${headline}</h1>
          ${subheadline ? `<p style="margin:22px 0 0;font-size:28px;line-height:1.42;color:rgba(255,255,255,0.9);max-width:800px;text-shadow:0 2px 14px rgba(0,0,0,0.4);">${subheadline}</p>` : ""}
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
