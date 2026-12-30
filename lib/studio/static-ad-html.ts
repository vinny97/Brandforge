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
  /** Optional second photo (e.g. generic/before photo on the left side of us_vs_them_split). */
  secondaryPhotoDataUri?: string | null;
  competitorLabel?: string | null;
  competitorBullets?: string[] | null;
  reviewHandle?: string | null;
  highlightWord?: string | null;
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
  } else if (input.layoutKey === "callout_diagram") {
    // Product Callout Diagram (inspired by Ryze Mushroom Coffee ad):
    // Bold top rounded banner + studio radial backdrop + centered hero product +
    // left & right pointer callout rows + bottom tabletop strip with CTA ribbon & brand wordmark.
    const rawBullets = (input.bullets ?? [])
      .map((b) => b.trim())
      .filter(Boolean);
    const fallbackPoints = [
      "Small-batch: Crafted fresh daily",
      "Real ingredients: Zero fillers or shortcuts",
      "Balanced flavour: Smooth, rich finish",
      "Local favourite: Loved by regulars",
      "Fast prep: Ready in moments",
      "Made with care: Consistent every time",
    ];
    const points = (rawBullets.length >= 4 ? rawBullets : fallbackPoints)
      .slice(0, 6)
      .map((entry, idx) => {
        const parts = entry.split(/[:—–-]/);
        const title = (parts[0] ?? entry).trim().toUpperCase().slice(0, 22);
        const detail =
          parts.length > 1
            ? parts.slice(1).join(" ").trim().slice(0, 32)
            : "";
        return { title, detail, num: idx + 1 };
      });
    const leftPoints = points.slice(0, Math.ceil(points.length / 2));
    const rightPoints = points.slice(Math.ceil(points.length / 2));
    const bannerBg = accent || "#EA580C";
    const ctaBg = primary && primary.toUpperCase() !== "#18181B" ? primary : "#1E7A2F";
    const ctaLabel = escapeHtml((input.cta || "TRY IT").trim().toUpperCase());
    const headlineLen = input.headline.trim().length;
    const bannerPx = headlineLen <= 18 ? 72 : headlineLen <= 30 ? 60 : 50;

    bodyMarkup = `
      <div class="canvas" style="position:relative;background:radial-gradient(circle at 50% 48%, #FFFFFF 0%, #EAF6FC 62%, #D4ECFA 100%);color:#111827;display:flex;flex-direction:column;justify-content:space-between;">
        <!-- Studio tabletop floor strip -->
        <div style="position:absolute;inset:auto 0 0 0;height:185px;background:linear-gradient(180deg,#E5E7EB 0%,#F3F4F6 26%,#D1D5DB 100%);z-index:1;"></div>

        <!-- Top rounded banner header -->
        <div style="position:relative;z-index:3;margin:0 64px;background:${bannerBg};color:#FFFFFF;border-radius:0 0 44px 44px;padding:38px 48px 44px;text-align:center;box-shadow:0 16px 36px rgba(0,0,0,0.14);">
          <h1 style="margin:0;font-family:${typo.headingFamily};font-size:${bannerPx}px;line-height:1.05;letter-spacing:-0.015em;font-weight:900;text-transform:uppercase;">${headline}</h1>
        </div>

        <!-- Middle 3-column callout diagram -->
        <div style="position:relative;z-index:3;flex:1;display:grid;grid-template-columns:285px 1fr 285px;align-items:center;padding:24px 30px 10px;gap:12px;">
          <!-- Left Callouts -->
          <div style="display:flex;flex-direction:column;gap:48px;">
            ${leftPoints
              .map(
                (p) => `
              <div style="display:flex;align-items:center;justify-content:flex-end;gap:12px;">
                <div style="text-align:right;flex:1;">
                  <div style="font-family:${typo.headingFamily};font-size:21px;font-weight:900;letter-spacing:0.01em;color:#111827;line-height:1.15;">${escapeHtml(p.title)}</div>
                  <div style="height:2px;background:#111827;margin:8px 0;"></div>
                  ${p.detail ? `<div style="font-size:19px;font-weight:500;color:#1F2937;line-height:1.25;">${escapeHtml(p.detail)}</div>` : ""}
                </div>
                <div style="width:66px;height:66px;border-radius:16px;background:#FFFFFF;border:2px solid #18181B;box-shadow:0 8px 20px rgba(0,0,0,0.12);display:flex;align-items:center;justify-content:center;font-family:${typo.headingFamily};font-size:26px;font-weight:900;color:${bannerBg};flex-shrink:0;">
                  0${p.num}
                </div>
              </div>`,
              )
              .join("")}
          </div>

          <!-- Center Hero Product Photo -->
          <div style="position:relative;height:760px;display:flex;align-items:center;justify-content:center;">
            <div style="position:absolute;bottom:24px;width:340px;height:44px;border-radius:999px;background:rgba(15,23,42,0.28);filter:blur(18px);"></div>
            <div style="position:relative;width:410px;height:670px;border-radius:30px;overflow:hidden;box-shadow:0 28px 60px rgba(15,23,42,0.26);border:6px solid #FFFFFF;background:#FFFFFF;">
              <img src="${escapeHtml(heroPhoto)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;" />
            </div>
          </div>

          <!-- Right Callouts -->
          <div style="display:flex;flex-direction:column;gap:48px;">
            ${rightPoints
              .map(
                (p) => `
              <div style="display:flex;align-items:center;justify-content:flex-start;gap:12px;">
                <div style="width:66px;height:66px;border-radius:16px;background:#FFFFFF;border:2px solid #18181B;box-shadow:0 8px 20px rgba(0,0,0,0.12);display:flex;align-items:center;justify-content:center;font-family:${typo.headingFamily};font-size:26px;font-weight:900;color:${bannerBg};flex-shrink:0;">
                  0${p.num}
                </div>
                <div style="text-align:left;flex:1;">
                  <div style="font-family:${typo.headingFamily};font-size:21px;font-weight:900;letter-spacing:0.01em;color:#111827;line-height:1.15;">${escapeHtml(p.title)}</div>
                  <div style="height:2px;background:#111827;margin:8px 0;"></div>
                  ${p.detail ? `<div style="font-size:19px;font-weight:500;color:#1F2937;line-height:1.25;">${escapeHtml(p.detail)}</div>` : ""}
                </div>
              </div>`,
              )
              .join("")}
          </div>
        </div>

        <!-- Bottom CTA ribbon + Brand wordmark -->
        <div style="position:relative;z-index:3;height:132px;display:flex;align-items:center;justify-content:space-between;padding-right:54px;">
          <div style="background:${ctaBg};color:#FFFFFF;font-family:${typo.headingFamily};font-size:34px;font-weight:900;letter-spacing:0.04em;padding:20px 56px 20px 44px;border-radius:0 18px 18px 0;box-shadow:0 10px 24px rgba(0,0,0,0.16);">
            ${ctaLabel}
          </div>
          <div style="font-family:${typo.headingFamily};font-size:34px;font-weight:800;letter-spacing:0.16em;text-transform:uppercase;color:#111827;">
            ${escapeHtml(input.brandName)}
          </div>
        </div>
      </div>`;
  } else if (input.layoutKey === "us_vs_them_split") {
    // Scalloped Us vs. Them Split (supports 2 images: Generic/Them on left, Our product on right):
    // Muted left panel with scalloped SVG divider, floating VS badge, crisp white right panel,
    // red X pain points on left vs green checkmarks on right.
    const leftPhoto = input.secondaryPhotoDataUri || heroPhoto;
    const isSamePhoto = !input.secondaryPhotoDataUri;
    const leftTitle = escapeHtml(
      (input.competitorLabel || "Generic Option").trim(),
    );
    const rightTitle = escapeHtml(input.brandName.trim() || "Us");
    const leftPoints = (
      input.competitorBullets?.filter(Boolean).length
        ? input.competitorBullets.filter(Boolean)
        : ["Inconsistent quality", "Overpriced extras", "Hard to get right"]
    ).slice(0, 3);
    const rightPoints = (
      input.bullets?.filter(Boolean).length
        ? input.bullets.filter(Boolean)
        : ["Crafted to last", "Ready in seconds", "Loved by customers"]
    ).slice(0, 3);
    const rightAccent =
      primary && primary.toUpperCase() !== "#18181B" ? primary : "#14532D";

    // Build crisp scalloped vertical edge SVG along x=540
    const scallopCount = 11;
    const stepH = height / scallopCount;
    const scallopPath = Array.from({ length: scallopCount }, (_, i) => {
      const yMid = Math.round((i + 0.5) * stepH);
      const y2 = Math.round((i + 1) * stepH);
      return `Q 572 ${yMid} 532 ${y2}`;
    }).join(" ");

    bodyMarkup = `
      <div class="canvas" style="position:relative;background:#FFFFFF;display:flex;flex-direction:row;">
        <!-- Scalloped Left Background SVG -->
        <svg viewBox="0 0 1080 ${height}" preserveAspectRatio="none" style="position:absolute;inset:0;width:100%;height:100%;z-index:1;">
          <path d="M 0 0 L 532 0 ${scallopPath} L 0 ${height} Z" fill="#82A093" />
        </svg>

        <!-- Floating VS Circle Badge -->
        <div style="position:absolute;left:50%;top:370px;transform:translate(-50%,-50%);z-index:5;width:154px;height:154px;border-radius:999px;background:#E5E7EB;box-shadow:0 12px 30px rgba(0,0,0,0.12);display:flex;align-items:center;justify-content:center;font-family:${typo.headingFamily};font-size:52px;font-weight:900;color:${rightAccent};letter-spacing:0.02em;">
          VS
        </div>

        <!-- Left Column (Generic / Them) -->
        <div style="position:relative;z-index:3;width:50%;padding:68px 54px 72px 46px;display:flex;flex-direction:column;align-items:center;justify-content:space-between;color:#FFFFFF;">
          <h2 style="margin:0;font-family:${typo.headingFamily};font-size:48px;line-height:1.1;font-weight:900;text-align:center;color:#FFFFFF;">${leftTitle}</h2>
          <div style="position:relative;width:320px;height:360px;border-radius:26px;overflow:hidden;box-shadow:0 18px 40px rgba(0,0,0,0.18);border:5px solid rgba(255,255,255,0.45);background:#6B877B;">
            <img src="${escapeHtml(leftPhoto)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;${isSamePhoto ? "filter:grayscale(65%) contrast(0.92);" : ""}" />
          </div>
          <div style="width:100%;display:flex;flex-direction:column;gap:34px;padding-top:16px;">
            ${leftPoints
              .map(
                (pt) => `
              <div style="display:flex;align-items:center;gap:18px;">
                <span style="width:54px;height:54px;border-radius:999px;background:#EF4444;color:#FFFFFF;display:inline-flex;align-items:center;justify-content:center;font-size:30px;font-weight:900;flex-shrink:0;box-shadow:0 6px 16px rgba(239,68,68,0.3);">✕</span>
                <span style="font-family:${typo.headingFamily};font-size:30px;line-height:1.2;font-weight:800;color:#FFFFFF;">${escapeHtml(pt)}</span>
              </div>`,
              )
              .join("")}
          </div>
        </div>

        <!-- Right Column (Us / Brand) -->
        <div style="position:relative;z-index:3;width:50%;padding:68px 46px 72px 62px;display:flex;flex-direction:column;align-items:center;justify-content:space-between;color:${rightAccent};">
          <h2 style="margin:0;font-family:${typo.headingFamily};font-size:52px;line-height:1.1;font-weight:900;text-align:center;color:${rightAccent};">${rightTitle}</h2>
          <div style="position:relative;width:320px;height:360px;border-radius:26px;overflow:hidden;box-shadow:0 22px 46px rgba(15,23,42,0.16);border:5px solid #F3F4F6;background:#FFFFFF;">
            <img src="${escapeHtml(heroPhoto)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;" />
          </div>
          <div style="width:100%;display:flex;flex-direction:column;gap:34px;padding-top:16px;">
            ${rightPoints
              .map(
                (pt) => `
              <div style="display:flex;align-items:center;gap:18px;">
                <span style="width:54px;height:54px;border-radius:999px;background:#4ADE80;color:#FFFFFF;display:inline-flex;align-items:center;justify-content:center;font-size:30px;font-weight:900;flex-shrink:0;box-shadow:0 6px 16px rgba(74,222,128,0.32);">✓</span>
                <span style="font-family:${typo.headingFamily};font-size:30px;line-height:1.2;font-weight:800;color:${rightAccent};">${escapeHtml(pt)}</span>
              </div>`,
              )
              .join("")}
          </div>
        </div>
      </div>`;
  } else if (input.layoutKey === "social_review_hero") {
    // Verified Social Review Hero (inspired by Henry Dog Bed ad):
    // Full-bleed real photo + top bold centered headline with accent-highlighted keyword +
    // floating white verified @handle customer review card over lower third.
    const rawHeadline = input.headline.trim();
    const words = rawHeadline.split(/\s+/);
    const targetHighlight =
      input.highlightWord?.trim() ||
      (words.length >= 3 ? words[words.length - 2] : words[words.length - 1]) ||
      "";
    const highlightColour =
      accent && accent.toUpperCase() !== "#18181B" ? accent : "#F5CBA7";
    const styledHeadline = words
      .map((w) => {
        const cleanW = w.replace(/[^a-zA-Z0-9]/g, "").toLowerCase();
        const cleanTarget = targetHighlight
          .replace(/[^a-zA-Z0-9]/g, "")
          .toLowerCase();
        if (cleanTarget && cleanW === cleanTarget) {
          return `<span style="color:${highlightColour};">${escapeHtml(w)}</span>`;
        }
        return escapeHtml(w);
      })
      .join(" ");

    const handleRaw =
      input.reviewHandle?.trim() ||
      `@${input.brandName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "")
        .slice(0, 14) || "happycustomer"}fan`;
    const reviewHandle = escapeHtml(
      handleRaw.startsWith("@") ? handleRaw : `@${handleRaw}`,
    );
    const reviewText =
      subheadline ||
      escapeHtml(
        `Honestly the best experience we've had all year. ${input.brandName} completely nailed every detail — could not recommend more!!`,
      );
    const headlineLen = rawHeadline.length;
    const finalPx = headlineLen <= 24 ? 86 : headlineLen <= 38 ? 72 : 60;

    bodyMarkup = `
      <div class="canvas" style="position:relative;color:#FFFFFF;padding:68px 64px 74px;display:flex;flex-direction:column;justify-content:space-between;">
        <img src="${escapeHtml(heroPhoto)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;" />
        <!-- Subtle top & bottom contrast scrim -->
        <div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(12,14,18,0.72) 0%,rgba(12,14,18,0.18) 32%,rgba(12,14,18,0.04) 55%,rgba(12,14,18,0.34) 100%);"></div>

        <!-- Top Bold Centered Headline with Accent Keyword -->
        <div style="position:relative;z-index:2;text-align:center;padding:0 16px;">
          <h1 style="margin:0;font-family:${typo.headingFamily};font-size:${finalPx}px;line-height:1.05;letter-spacing:-0.025em;font-weight:900;text-shadow:0 6px 28px rgba(0,0,0,0.45);">${styledHeadline}</h1>
        </div>

        <!-- Floating Verified Social Review Card -->
        <div style="position:relative;z-index:2;margin:0 auto;width:100%;max-width:860px;background:#FFFFFF;color:#111827;border-radius:22px;padding:38px 42px;box-shadow:0 28px 64px rgba(0,0,0,0.32);">
          <div style="display:flex;align-items:center;gap:10px;margin-bottom:16px;">
            <span style="font-family:${typo.headingFamily};font-size:28px;font-weight:800;color:#111827;">${reviewHandle}</span>
            <span style="width:28px;height:28px;border-radius:999px;background:#1D9BF0;color:#FFFFFF;display:inline-flex;align-items:center;justify-content:center;font-size:17px;font-weight:900;">✓</span>
          </div>
          <p style="margin:0;font-size:29px;line-height:1.42;font-weight:500;color:#1F2937;">${reviewText}</p>
        </div>
      </div>`;
  } else if (input.layoutKey === "before_after_split") {
    // Before & After Split (2 images) — side-by-side transformation with BEFORE/AFTER pills & bold bottom headline.
    const beforePhoto = input.secondaryPhotoDataUri || heroPhoto;
    const isSame = !input.secondaryPhotoDataUri;
    const headlineLen = input.headline.trim().length;
    const finalPx = headlineLen <= 22 ? 66 : headlineLen <= 38 ? 56 : 48;
    const panelBg = primary && primary.toUpperCase() !== "#EA5837" ? primary : "#18181B";

    bodyMarkup = `
      <div class="canvas" style="position:relative;background:${panelBg};color:#FFFFFF;display:flex;flex-direction:column;">
        <div style="position:relative;height:${Math.round(height * 0.74)}px;display:flex;flex-direction:row;gap:6px;background:#FFFFFF;">
          <div style="position:relative;flex:1;overflow:hidden;">
            <img src="${escapeHtml(beforePhoto)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;${isSame ? "filter:grayscale(70%) brightness(0.88);" : ""}" />
            <span style="position:absolute;top:36px;left:32px;background:rgba(15,23,42,0.82);color:#FFFFFF;font-family:${typo.headingFamily};font-size:24px;font-weight:800;letter-spacing:0.08em;padding:12px 28px;border-radius:999px;">BEFORE</span>
          </div>
          <div style="position:relative;flex:1;overflow:hidden;">
            <img src="${escapeHtml(heroPhoto)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;" />
            <span style="position:absolute;top:36px;right:32px;background:${accent};color:#FFFFFF;font-family:${typo.headingFamily};font-size:24px;font-weight:800;letter-spacing:0.08em;padding:12px 28px;border-radius:999px;box-shadow:0 8px 20px rgba(0,0,0,0.22);">AFTER</span>
          </div>
        </div>
        <div style="flex:1;padding:36px 64px 44px;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;gap:12px;">
          <h1 style="margin:0;font-family:${typo.headingFamily};font-size:${finalPx}px;line-height:1.06;letter-spacing:-0.025em;font-weight:900;color:#FFFFFF;">${headline}</h1>
          ${subheadline ? `<p style="margin:0;font-size:25px;line-height:1.4;color:rgba(255,255,255,0.82);max-width:860px;">${subheadline}</p>` : ""}
        </div>
      </div>`;
  } else if (input.layoutKey === "five_star_hero") {
    // 5-Star Review Hero — full-bleed photo + golden ★★★★★ row + bold pull-quote + verified attribution pill.
    const headlineLen = input.headline.trim().length;
    const finalPx = headlineLen <= 24 ? 76 : headlineLen <= 42 ? 62 : 52;
    const reviewer = escapeHtml((input.reviewHandle || `Verified ${input.brandName} customer`).replace(/^@/, ""));

    bodyMarkup = `
      <div class="canvas" style="position:relative;color:#FFFFFF;padding:84px 72px;display:flex;flex-direction:column;justify-content:flex-end;">
        <img src="${escapeHtml(heroPhoto)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;" />
        <div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(14,14,18,0.10) 0%,rgba(14,14,18,0.18) 42%,rgba(14,14,18,0.88) 100%);"></div>
        <div style="position:relative;z-index:2;display:flex;flex-direction:column;gap:22px;max-width:920px;">
          <div style="font-size:44px;letter-spacing:8px;color:#FBBF24;text-shadow:0 4px 16px rgba(0,0,0,0.4);">★★★★★</div>
          <h1 style="margin:0;font-family:${typo.headingFamily};font-size:${finalPx}px;line-height:1.06;letter-spacing:-0.025em;font-weight:900;text-shadow:0 4px 24px rgba(0,0,0,0.4);">“${headline}”</h1>
          ${subheadline ? `<p style="margin:0;font-size:26px;line-height:1.45;color:rgba(255,255,255,0.88);max-width:820px;">${subheadline}</p>` : ""}
          <div style="display:inline-flex;align-items:center;gap:12px;margin-top:6px;">
            <span style="width:10px;height:10px;border-radius:999px;background:#4ADE80;display:inline-block;"></span>
            <span style="font-size:22px;font-weight:700;letter-spacing:0.04em;color:rgba(255,255,255,0.92);">— ${reviewer}</span>
          </div>
        </div>
      </div>`;
  } else if (input.layoutKey === "notes_app_hook") {
    // Viral Apple Notes App Hook — authentic iOS Notes card floating cleanly over a real photo backdrop.
    const items = (input.bullets ?? []).map((b) => b.trim()).filter(Boolean).slice(0, 4);
    const noteItems = items.length ? items : [
      subheadline || `Why locals keep coming back to ${input.brandName}`,
      "Freshly prepared every single day",
      "Zero shortcuts, 100% real craft",
    ];
    const headlineLen = input.headline.trim().length;
    const finalPx = headlineLen <= 24 ? 54 : headlineLen <= 42 ? 46 : 40;

    bodyMarkup = `
      <div class="canvas" style="position:relative;padding:64px;display:flex;align-items:center;justify-content:center;">
        <img src="${escapeHtml(heroPhoto)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;filter:brightness(0.76);" />
        <div style="position:relative;z-index:2;width:100%;max-width:860px;background:#FFFDF7;border-radius:28px;overflow:hidden;box-shadow:0 36px 84px rgba(0,0,0,0.38);border:1px solid rgba(0,0,0,0.08);">
          <div style="background:#FAF5E4;border-bottom:1px solid #EFE6CE;padding:24px 40px;display:flex;align-items:center;justify-content:space-between;color:#D97706;font-size:22px;font-weight:700;">
            <span>‹ Notes</span>
            <span style="color:#9CA3AF;font-weight:500;font-size:19px;">Today</span>
          </div>
          <div style="padding:48px 46px 56px;color:#18181B;">
            <h1 style="margin:0 0 28px;font-family:${typo.headingFamily};font-size:${finalPx}px;line-height:1.12;letter-spacing:-0.02em;font-weight:800;color:#18181B;">${headline}</h1>
            <div style="display:flex;flex-direction:column;gap:20px;">
              ${noteItems
                .map(
                  (line) => `
                <div style="display:flex;align-items:flex-start;gap:16px;font-size:27px;line-height:1.4;color:#27272A;">
                  <span style="color:#D97706;font-weight:900;flex-shrink:0;">•</span>
                  <span>${escapeHtml(line)}</span>
                </div>`,
                )
                .join("")}
            </div>
          </div>
        </div>
      </div>`;
  } else if (input.layoutKey === "imessage_proof") {
    // Text Message Proof — real lifestyle photo backdrop with 2 authentic iMessage speech bubbles.
    const question = escapeHtml(
      (input.competitorLabel || `Wait where did you go for this?! Looks unreal`).trim(),
    );
    const reply = subheadline
      ? subheadline
      : escapeHtml(`${input.brandName}!! Honestly the best we've tried all year — go before the weekend rush!`);

    bodyMarkup = `
      <div class="canvas" style="position:relative;padding:72px 58px;display:flex;flex-direction:column;justify-content:flex-end;">
        <img src="${escapeHtml(heroPhoto)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;" />
        <div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,0.08) 0%,rgba(0,0,0,0.16) 45%,rgba(0,0,0,0.68) 100%);"></div>
        <div style="position:relative;z-index:2;display:flex;flex-direction:column;gap:20px;width:100%;">
          <!-- Incoming grey bubble -->
          <div style="align-self:flex-start;max-width:78%;background:rgba(243,244,246,0.96);color:#111827;border-radius:30px 30px 30px 8px;padding:26px 34px;font-size:28px;line-height:1.35;font-weight:500;box-shadow:0 16px 36px rgba(0,0,0,0.22);">
            ${question}
          </div>
          <!-- Outgoing blue/brand reply bubble -->
          <div style="align-self:flex-end;max-width:82%;background:#007AFF;color:#FFFFFF;border-radius:30px 30px 8px 30px;padding:28px 36px;font-size:28px;line-height:1.38;font-weight:600;box-shadow:0 18px 40px rgba(0,0,0,0.28);">
            ${reply}
          </div>
          <div style="align-self:flex-end;font-size:19px;font-weight:600;color:rgba(255,255,255,0.8);padding-right:8px;">
            Delivered · ${escapeHtml(input.brandName)}
          </div>
        </div>
      </div>`;
  } else if (input.layoutKey === "menu_feature_card") {
    // Menu & Highlights Card — top hero photo + warm cream editorial menu card with 3 signature highlights.
    const items = (input.bullets ?? []).map((b) => b.trim()).filter(Boolean).slice(0, 3);
    const menuItems = items.length ? items : [
      "House Signature: Freshly made to order",
      "Seasonal Special: Limited small-batch run",
      "Local Classic: Our #1 customer favourite",
    ];
    const headingCol = primary && primary.toUpperCase() !== "#EA5837" ? primary : "#1F2937";

    bodyMarkup = `
      <div class="canvas" style="position:relative;background:#FAF6EE;color:#1F2937;display:flex;flex-direction:column;">
        <div style="position:relative;height:${Math.round(height * 0.50)}px;width:100%;overflow:hidden;">
          <img src="${escapeHtml(heroPhoto)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;" />
        </div>
        <div style="flex:1;padding:44px 64px 52px;display:flex;flex-direction:column;justify-content:space-between;">
          <div>
            <div style="font-size:19px;font-weight:800;letter-spacing:0.16em;text-transform:uppercase;color:${accent};margin-bottom:10px;">${escapeHtml(input.brandName)}</div>
            <h1 style="margin:0;font-family:${typo.headingFamily};font-size:58px;line-height:1.06;letter-spacing:-0.025em;font-weight:900;color:${headingCol};">${headline}</h1>
          </div>
          <div style="display:flex;flex-direction:column;gap:22px;margin-top:20px;">
            ${menuItems
              .map((entry, idx) => {
                const parts = entry.split(/[:—–-]/);
                const title = (parts[0] ?? entry).trim();
                const desc = parts.length > 1 ? parts.slice(1).join(" ").trim() : "";
                return `
                <div style="display:flex;align-items:baseline;justify-content:space-between;gap:16px;padding-bottom:16px;border-bottom:1.5px dashed rgba(31,41,55,0.2);">
                  <div>
                    <div style="font-family:${typo.headingFamily};font-size:27px;font-weight:800;color:#18181B;">${escapeHtml(title)}</div>
                    ${desc ? `<div style="font-size:21px;color:#52525B;margin-top:4px;">${escapeHtml(desc)}</div>` : ""}
                  </div>
                  <span style="font-family:${typo.headingFamily};font-size:22px;font-weight:800;color:${accent};flex-shrink:0;">0${idx + 1}</span>
                </div>`;
              })
              .join("")}
          </div>
        </div>
      </div>`;
  } else if (input.layoutKey === "numbered_reasons") {
    // 3 Reasons Why — bold header + rounded hero photo + 3 numbered accent benefit rows.
    const items = (input.bullets ?? []).map((b) => b.trim()).filter(Boolean).slice(0, 3);
    const reasons = items.length ? items : [
      "Crafted fresh with zero compromises",
      "Friendly local service every visit",
      "Trusted by hundreds of regulars",
    ];
    const headingCol = primary && primary.toUpperCase() !== "#EA5837" ? primary : "#18181B";

    bodyMarkup = `
      <div class="canvas" style="position:relative;background:#FFFFFF;color:#18181B;padding:64px 60px;display:flex;flex-direction:column;justify-content:space-between;gap:32px;">
        <h1 style="margin:0;font-family:${typo.headingFamily};font-size:64px;line-height:1.04;letter-spacing:-0.025em;font-weight:900;color:${headingCol};">${headline}</h1>
        <div style="position:relative;height:460px;border-radius:26px;overflow:hidden;box-shadow:0 20px 50px rgba(15,23,42,0.12);">
          <img src="${escapeHtml(heroPhoto)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;" />
        </div>
        <div style="display:flex;flex-direction:column;gap:22px;">
          ${reasons
            .map(
              (pt, idx) => `
            <div style="display:flex;align-items:center;gap:22px;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:20px;padding:22px 28px;">
              <span style="width:54px;height:54px;border-radius:14px;background:${accent};color:#FFFFFF;font-family:${typo.headingFamily};font-size:26px;font-weight:900;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;">0${idx + 1}</span>
              <span style="font-family:${typo.headingFamily};font-size:27px;line-height:1.25;font-weight:700;color:#1E293B;">${escapeHtml(pt)}</span>
            </div>`,
            )
            .join("")}
        </div>
      </div>`;
  } else if (input.layoutKey === "press_quote_badge") {
    // Editorial Pull-Quote — magazine-style hero photo + large serif pull-quote + italic publication bar.
    const headlineLen = input.headline.trim().length;
    const finalPx = headlineLen <= 26 ? 72 : headlineLen <= 46 ? 58 : 48;
    const pubLabel = escapeHtml((input.badge || `${input.brandName} · Local Favourite`).trim());

    bodyMarkup = `
      <div class="canvas" style="position:relative;color:#FFFFFF;padding:88px 76px;display:flex;flex-direction:column;justify-content:space-between;">
        <img src="${escapeHtml(heroPhoto)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;" />
        <div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(15,15,18,0.42) 0%,rgba(15,15,18,0.22) 38%,rgba(15,15,18,0.88) 100%);"></div>
        <div style="position:relative;z-index:2;align-self:flex-start;border-bottom:2px solid rgba(255,255,255,0.7);padding-bottom:10px;font-size:22px;font-weight:700;letter-spacing:0.18em;text-transform:uppercase;">
          ${pubLabel}
        </div>
        <div style="position:relative;z-index:2;max-width:900px;">
          <h1 style="margin:0;font-family:Georgia,'Playfair Display',serif;font-style:italic;font-size:${finalPx}px;line-height:1.1;letter-spacing:-0.015em;font-weight:700;text-shadow:0 4px 28px rgba(0,0,0,0.45);">“${headline}”</h1>
          ${subheadline ? `<p style="margin:24px 0 0;font-size:25px;line-height:1.45;color:rgba(255,255,255,0.86);max-width:780px;">${subheadline}</p>` : ""}
        </div>
      </div>`;
  } else if (input.layoutKey === "flash_offer_ticket") {
    // VIP Offer Ticket — perforated dashed-border voucher card floating cleanly over a real photo.
    const offerBadge = escapeHtml((input.badge || "LIMITED OFFER").trim().toUpperCase());
    const ctaText = escapeHtml((input.cta || "CLAIM THIS WEEK").trim().toUpperCase());
    const headlineLen = input.headline.trim().length;
    const finalPx = headlineLen <= 20 ? 68 : headlineLen <= 36 ? 56 : 46;

    bodyMarkup = `
      <div class="canvas" style="position:relative;padding:64px;display:flex;flex-direction:column;justify-content:flex-end;">
        <img src="${escapeHtml(heroPhoto)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;" />
        <div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(15,15,18,0.08) 0%,rgba(15,15,18,0.42) 100%);"></div>
        <div style="position:relative;z-index:2;background:#FFFDF9;color:#18181B;border-radius:26px;padding:18px;box-shadow:0 32px 72px rgba(0,0,0,0.34);">
          <div style="border:3px dashed ${accent};border-radius:18px;padding:42px 44px;display:flex;flex-direction:column;align-items:center;text-align:center;gap:18px;">
            <span style="background:${accent};color:#FFFFFF;font-family:${typo.headingFamily};font-size:20px;font-weight:800;letter-spacing:0.12em;padding:10px 26px;border-radius:999px;">${offerBadge}</span>
            <h1 style="margin:0;font-family:${typo.headingFamily};font-size:${finalPx}px;line-height:1.05;letter-spacing:-0.025em;font-weight:900;color:#18181B;">${headline}</h1>
            ${subheadline ? `<p style="margin:0;font-size:25px;line-height:1.42;color:#52525B;max-width:740px;">${subheadline}</p>` : ""}
            <div style="margin-top:8px;font-family:${typo.headingFamily};font-size:22px;font-weight:800;letter-spacing:0.1em;color:${accent};">
              ${ctaText} · ${escapeHtml(input.brandName.toUpperCase())}
            </div>
          </div>
        </div>
      </div>`;
  } else if (input.layoutKey === "founder_note_card") {
    // Founder Note Card — warm human editorial layout: rounded venue/team photo + personal note + brand sign-off.
    const headingCol = primary && primary.toUpperCase() !== "#EA5837" ? primary : "#18181B";
    const headlineLen = input.headline.trim().length;
    const finalPx = headlineLen <= 24 ? 58 : headlineLen <= 40 ? 48 : 42;

    bodyMarkup = `
      <div class="canvas" style="position:relative;background:#F7F3EC;color:#18181B;padding:64px;display:flex;flex-direction:column;justify-content:space-between;gap:34px;">
        <div style="position:relative;height:560px;border-radius:28px;overflow:hidden;box-shadow:0 22px 54px rgba(24,24,27,0.14);">
          <img src="${escapeHtml(heroPhoto)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;" />
        </div>
        <div style="flex:1;background:#FFFFFF;border-radius:28px;padding:48px 52px;box-shadow:0 16px 40px rgba(24,24,27,0.06);display:flex;flex-direction:column;justify-content:space-between;">
          <div>
            <h1 style="margin:0;font-family:${typo.headingFamily};font-size:${finalPx}px;line-height:1.1;letter-spacing:-0.02em;font-weight:800;color:${headingCol};">${headline}</h1>
            ${subheadline ? `<p style="margin:20px 0 0;font-size:26px;line-height:1.48;color:#3F3F46;">${subheadline}</p>` : ""}
          </div>
          <div style="margin-top:24px;padding-top:20px;border-top:1px solid #E4E4E7;display:flex;align-items:center;justify-content:space-between;">
            <span style="font-family:Georgia,serif;font-style:italic;font-size:28px;font-weight:700;color:${headingCol};">— Team ${escapeHtml(input.brandName)}</span>
            <span style="width:14px;height:14px;border-radius:999px;background:${accent};"></span>
          </div>
        </div>
      </div>`;
  } else if (input.layoutKey === "ugc_sticky_postit") {
    // Viral Sticky Note — full-bleed real photo with an authentic slightly tilted sticky-note card pinned over lower third.
    const headlineLen = input.headline.trim().length;
    const finalPx = headlineLen <= 22 ? 56 : headlineLen <= 38 ? 46 : 40;

    bodyMarkup = `
      <div class="canvas" style="position:relative;padding:64px;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;">
        <img src="${escapeHtml(heroPhoto)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;" />
        <div style="position:relative;z-index:2;width:100%;max-width:760px;background:#FEF08A;color:#18181B;border-radius:10px;padding:48px 52px;transform:rotate(-1.8deg);box-shadow:0 28px 64px rgba(0,0,0,0.34);">
          <div style="position:absolute;top:-16px;left:50%;transform:translateX(-50%);width:130px;height:34px;background:rgba(255,255,255,0.68);border-radius:4px;box-shadow:0 2px 6px rgba(0,0,0,0.12);"></div>
          <div style="font-size:19px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;color:#854D0E;margin-bottom:12px;">REMINDER</div>
          <h1 style="margin:0;font-family:${typo.headingFamily};font-size:${finalPx}px;line-height:1.1;letter-spacing:-0.02em;font-weight:900;color:#18181B;">${headline}</h1>
          ${subheadline ? `<p style="margin:18px 0 0;font-size:25px;line-height:1.42;color:#422006;font-weight:500;">${subheadline}</p>` : ""}
        </div>
      </div>`;
  } else if (input.layoutKey === "film_strip_35mm") {
    // 35mm Film Frame — moody matte film border with subtle frame code & warm editorial caption below.
    const headlineLen = input.headline.trim().length;
    const finalPx = headlineLen <= 22 ? 64 : headlineLen <= 38 ? 54 : 46;
    bodyMarkup = `
      <div class="canvas" style="position:relative;background:#111113;color:#F4F1EA;padding:48px 54px 56px;display:flex;flex-direction:column;justify-content:space-between;gap:24px;">
        <div style="display:flex;align-items:center;justify-content:space-between;font-family:monospace;font-size:18px;letter-spacing:0.18em;color:#D97706;">
          <span>KODAK PORTRA 400</span>
          <span>36A · ${escapeHtml(input.brandName.toUpperCase().slice(0, 16))}</span>
        </div>
        <div style="position:relative;flex:1;border-radius:8px;overflow:hidden;border:2px solid rgba(255,255,255,0.12);">
          <img src="${escapeHtml(heroPhoto)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;" />
        </div>
        <div style="padding-top:8px;">
          <h1 style="margin:0;font-family:${typo.headingFamily};font-size:${finalPx}px;line-height:1.06;letter-spacing:-0.02em;font-weight:800;color:#FFFFFF;">${headline}</h1>
          ${subheadline ? `<p style="margin:12px 0 0;font-size:24px;line-height:1.4;color:rgba(244,241,234,0.75);">${subheadline}</p>` : ""}
        </div>
      </div>`;
  } else if (input.layoutKey === "split_diagonal_hero") {
    // Soft Arch Split — full-bleed photo framed cleanly above an organic curved cream bottom card.
    const headingCol = primary && primary.toUpperCase() !== "#EA5837" ? primary : "#18181B";
    const headlineLen = input.headline.trim().length;
    const finalPx = headlineLen <= 22 ? 68 : headlineLen <= 38 ? 56 : 48;
    bodyMarkup = `
      <div class="canvas" style="position:relative;background:#FAF7F2;color:#18181B;display:flex;flex-direction:column;">
        <div style="position:relative;height:${Math.round(height * 0.68)}px;width:100%;overflow:hidden;border-radius:0 0 120px 0;">
          <img src="${escapeHtml(heroPhoto)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;" />
        </div>
        <div style="flex:1;padding:42px 68px 54px;display:flex;flex-direction:column;justify-content:center;gap:14px;">
          <h1 style="margin:0;font-family:${typo.headingFamily};font-size:${finalPx}px;line-height:1.05;letter-spacing:-0.025em;font-weight:900;color:${headingCol};">${headline}</h1>
          ${subheadline ? `<p style="margin:0;font-size:25px;line-height:1.42;color:#52525B;max-width:880px;">${subheadline}</p>` : ""}
        </div>
      </div>`;
  } else if (input.layoutKey === "vertical_ribbon_photo") {
    // Side Label Photo — 90% unobstructed hero photo with crisp vertical typographic ribbon along left edge.
    const ribbonBg = primary && primary.toUpperCase() !== "#EA5837" ? primary : "#18181B";
    const headlineLen = input.headline.trim().length;
    const finalPx = headlineLen <= 20 ? 74 : headlineLen <= 36 ? 60 : 50;
    bodyMarkup = `
      <div class="canvas" style="position:relative;display:flex;flex-direction:row;background:${ribbonBg};">
        <div style="width:116px;background:${ribbonBg};color:#FFFFFF;display:flex;align-items:center;justify-content:center;flex-shrink:0;">
          <div style="writing-mode:vertical-rl;transform:rotate(180deg);font-family:${typo.headingFamily};font-size:24px;font-weight:800;letter-spacing:0.24em;text-transform:uppercase;color:rgba(255,255,255,0.88);">
            ${escapeHtml(input.brandName)}
          </div>
        </div>
        <div style="position:relative;flex:1;overflow:hidden;display:flex;flex-direction:column;justify-content:flex-end;padding:64px 56px;">
          <img src="${escapeHtml(heroPhoto)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;" />
          <div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,0.02) 45%,rgba(0,0,0,0.78) 100%);"></div>
          <div style="position:relative;z-index:2;color:#FFFFFF;">
            <h1 style="margin:0;font-family:${typo.headingFamily};font-size:${finalPx}px;line-height:1.05;letter-spacing:-0.025em;font-weight:900;text-shadow:0 4px 20px rgba(0,0,0,0.35);">${headline}</h1>
            ${subheadline ? `<p style="margin:16px 0 0;font-size:25px;line-height:1.4;color:rgba(255,255,255,0.88);">${subheadline}</p>` : ""}
          </div>
        </div>
      </div>`;
  } else if (input.layoutKey === "dual_photo_collage") {
    // Two-Photo Story Grid (supports 2 images) — paired editorial photos + floating clean centered pill.
    const secondPhoto = input.secondaryPhotoDataUri || heroPhoto;
    const headlineLen = input.headline.trim().length;
    const finalPx = headlineLen <= 22 ? 52 : headlineLen <= 38 ? 44 : 38;
    bodyMarkup = `
      <div class="canvas" style="position:relative;background:#FAF8F5;padding:34px;display:flex;flex-direction:column;gap:22px;">
        <div style="position:relative;flex:1;border-radius:24px;overflow:hidden;">
          <img src="${escapeHtml(heroPhoto)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;" />
        </div>
        <div style="position:relative;flex:1;border-radius:24px;overflow:hidden;">
          <img src="${escapeHtml(secondPhoto)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;" />
        </div>
        <div style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:4;background:rgba(255,255,255,0.96);border-radius:24px;padding:28px 48px;box-shadow:0 24px 60px rgba(0,0,0,0.22);text-align:center;max-width:820px;border:1px solid rgba(24,24,27,0.06);">
          <h1 style="margin:0;font-family:${typo.headingFamily};font-size:${finalPx}px;line-height:1.1;letter-spacing:-0.02em;font-weight:900;color:#18181B;">${headline}</h1>
          ${subheadline ? `<p style="margin:10px 0 0;font-size:22px;line-height:1.35;color:#52525B;">${subheadline}</p>` : ""}
        </div>
      </div>`;
  } else if (input.layoutKey === "floating_polaroid_tilt") {
    // Tilted Scrapbook — softly blurred tonal photo backdrop with a crisp tilted Polaroid print in center.
    const headlineLen = input.headline.trim().length;
    const finalPx = headlineLen <= 24 ? 50 : headlineLen <= 40 ? 42 : 36;
    bodyMarkup = `
      <div class="canvas" style="position:relative;padding:72px;display:flex;align-items:center;justify-content:center;">
        <img src="${escapeHtml(heroPhoto)}" alt="" style="position:absolute;inset:-24px;width:calc(100% + 48px);height:calc(100% + 48px);object-fit:cover;filter:blur(20px) brightness(0.72);" />
        <div style="position:relative;z-index:2;width:820px;height:1040px;background:#FFFFFF;border-radius:14px;padding:34px 34px 56px;transform:rotate(-2.2deg);box-shadow:0 36px 90px rgba(0,0,0,0.42);display:flex;flex-direction:column;justify-content:space-between;">
          <div style="position:relative;flex:1;border-radius:6px;overflow:hidden;">
            <img src="${escapeHtml(heroPhoto)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;" />
          </div>
          <div style="padding-top:30px;text-align:center;">
            <h1 style="margin:0;font-family:${typo.headingFamily};font-size:${finalPx}px;line-height:1.12;letter-spacing:-0.02em;font-weight:800;color:#18181B;">${headline}</h1>
            ${subheadline ? `<p style="margin:10px 0 0;font-size:22px;color:#52525B;">${subheadline}</p>` : ""}
          </div>
        </div>
      </div>`;
  } else if (input.layoutKey === "editorial_corner_tag") {
    // Minimal Corner Tag — 95% unobstructed full-bleed photo with a crisp bottom-left editorial white tag.
    const headlineLen = input.headline.trim().length;
    const finalPx = headlineLen <= 22 ? 54 : headlineLen <= 38 ? 44 : 38;
    bodyMarkup = `
      <div class="canvas" style="position:relative;padding:52px;display:flex;flex-direction:column;justify-content:flex-end;align-items:flex-start;">
        <img src="${escapeHtml(heroPhoto)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;" />
        <div style="position:relative;z-index:2;background:rgba(255,255,255,0.95);color:#18181B;border-radius:20px;padding:32px 42px;max-width:740px;box-shadow:0 22px 54px rgba(0,0,0,0.26);border-left:6px solid ${accent};">
          <h1 style="margin:0;font-family:${typo.headingFamily};font-size:${finalPx}px;line-height:1.08;letter-spacing:-0.02em;font-weight:900;color:#18181B;">${headline}</h1>
          ${subheadline ? `<p style="margin:12px 0 0;font-size:23px;line-height:1.4;color:#52525B;">${subheadline}</p>` : ""}
        </div>
      </div>`;
  } else if (input.layoutKey === "hours_location_card") {
    // Opening / Visit Us Card — hero venue/product photo on top + crisp lower card with hours/location details.
    const details = (input.bullets ?? []).map((b) => b.trim()).filter(Boolean).slice(0, 3);
    const rows = details.length ? details : ["Open Tue–Sun · 8am – 5pm", "Walk-ins always welcome", `Visit ${input.brandName}`];
    const headingCol = primary && primary.toUpperCase() !== "#EA5837" ? primary : "#18181B";
    bodyMarkup = `
      <div class="canvas" style="position:relative;background:#FFFFFF;color:#18181B;display:flex;flex-direction:column;">
        <div style="position:relative;height:${Math.round(height * 0.56)}px;width:100%;overflow:hidden;">
          <img src="${escapeHtml(heroPhoto)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;" />
        </div>
        <div style="flex:1;padding:44px 64px 52px;display:flex;flex-direction:column;justify-content:space-between;">
          <div>
            <div style="width:48px;height:4px;border-radius:999px;background:${accent};margin-bottom:16px;"></div>
            <h1 style="margin:0;font-family:${typo.headingFamily};font-size:58px;line-height:1.06;letter-spacing:-0.025em;font-weight:900;color:${headingCol};">${headline}</h1>
          </div>
          <div style="display:flex;flex-direction:column;gap:14px;margin-top:18px;">
            ${rows
              .map(
                (r) => `
              <div style="display:flex;align-items:center;gap:14px;font-size:25px;font-weight:600;color:#3F3F46;">
                <span style="width:10px;height:10px;border-radius:999px;background:${accent};flex-shrink:0;"></span>
                <span>${escapeHtml(r)}</span>
              </div>`,
              )
              .join("")}
          </div>
        </div>
      </div>`;
  } else if (input.layoutKey === "countdown_drop_card") {
    // New Drop / Launch Card — bold top launch pill + centered rounded hero photo + punchy bottom headline.
    const badgeText = escapeHtml((input.badge || "JUST LAUNCHED").trim().toUpperCase());
    const bg = primary && primary.toUpperCase() !== "#EA5837" ? primary : "#141418";
    const headlineLen = input.headline.trim().length;
    const finalPx = headlineLen <= 22 ? 68 : headlineLen <= 38 ? 56 : 48;
    bodyMarkup = `
      <div class="canvas" style="position:relative;background:${bg};color:#FFFFFF;padding:56px 64px 64px;display:flex;flex-direction:column;align-items:center;justify-content:space-between;text-align:center;gap:30px;">
        <span style="background:${accent};color:#FFFFFF;font-family:${typo.headingFamily};font-size:22px;font-weight:900;letter-spacing:0.14em;padding:12px 32px;border-radius:999px;">${badgeText}</span>
        <div style="position:relative;width:100%;flex:1;border-radius:28px;overflow:hidden;border:4px solid rgba(255,255,255,0.16);box-shadow:0 28px 64px rgba(0,0,0,0.4);">
          <img src="${escapeHtml(heroPhoto)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;" />
        </div>
        <div>
          <h1 style="margin:0;font-family:${typo.headingFamily};font-size:${finalPx}px;line-height:1.05;letter-spacing:-0.025em;font-weight:900;color:#FFFFFF;">${headline}</h1>
          ${subheadline ? `<p style="margin:14px auto 0;font-size:25px;line-height:1.4;color:rgba(255,255,255,0.8);max-width:820px;">${subheadline}</p>` : ""}
        </div>
      </div>`;
  } else if (input.layoutKey === "step_by_step_3") {
    // 3-Step Process — clean 1 -> 2 -> 3 flow card with rounded visual preview (SaaS, salons, clinics, services).
    const raw = (input.bullets ?? []).map((b) => b.trim()).filter(Boolean).slice(0, 3);
    const steps = raw.length ? raw : ["Book in 60 seconds online", "Tailored to your exact goals", "Walk out loving the result"];
    const headingCol = primary && primary.toUpperCase() !== "#EA5837" ? primary : "#0F172A";
    bodyMarkup = `
      <div class="canvas" style="position:relative;background:#F8FAFC;color:#0F172A;padding:64px 60px;display:flex;flex-direction:column;justify-content:space-between;gap:28px;">
        <div>
          <div style="font-size:20px;font-weight:800;letter-spacing:0.14em;text-transform:uppercase;color:${accent};margin-bottom:10px;">HOW IT WORKS</div>
          <h1 style="margin:0;font-family:${typo.headingFamily};font-size:62px;line-height:1.04;letter-spacing:-0.025em;font-weight:900;color:${headingCol};">${headline}</h1>
        </div>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:18px;">
          ${steps
            .map(
              (st, idx) => `
            <div style="background:#FFFFFF;border:1px solid #E2E8F0;border-radius:22px;padding:28px 24px;display:flex;flex-direction:column;gap:14px;box-shadow:0 8px 24px rgba(15,23,42,0.05);">
              <span style="width:46px;height:46px;border-radius:12px;background:${accent};color:#FFFFFF;font-family:${typo.headingFamily};font-size:22px;font-weight:900;display:inline-flex;align-items:center;justify-content:center;">${idx + 1}</span>
              <span style="font-family:${typo.headingFamily};font-size:24px;line-height:1.28;font-weight:700;color:#1E293B;">${escapeHtml(st)}</span>
            </div>`,
            )
            .join("")}
        </div>
        <div style="position:relative;height:440px;border-radius:26px;overflow:hidden;box-shadow:0 20px 50px rgba(15,23,42,0.12);">
          <img src="${escapeHtml(heroPhoto)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;" />
        </div>
      </div>`;
  } else if (input.layoutKey === "ingredient_macro_bar") {
    // Signature Craft Strip — full-bleed photo + top headline + 3 crisp frosted trait pills along bottom.
    const raw = (input.bullets ?? []).map((b) => b.trim()).filter(Boolean).slice(0, 3);
    const pills = raw.length ? raw : ["Small Batch", "Fresh Daily", "Local Craft"];
    const headlineLen = input.headline.trim().length;
    const finalPx = headlineLen <= 20 ? 84 : headlineLen <= 34 ? 70 : 58;
    bodyMarkup = `
      <div class="canvas" style="position:relative;color:#FFFFFF;padding:72px 60px 64px;display:flex;flex-direction:column;justify-content:space-between;">
        <img src="${escapeHtml(heroPhoto)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;" />
        <div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(14,14,18,0.72) 0%,rgba(14,14,18,0.06) 38%,rgba(14,14,18,0.06) 66%,rgba(14,14,18,0.76) 100%);"></div>
        <div style="position:relative;z-index:2;">
          <h1 style="margin:0;font-family:${typo.headingFamily};font-size:${finalPx}px;line-height:1.03;letter-spacing:-0.025em;font-weight:900;text-shadow:0 4px 24px rgba(0,0,0,0.4);max-width:900px;">${headline}</h1>
        </div>
        <div style="position:relative;z-index:2;display:grid;grid-template-columns:repeat(3,1fr);gap:16px;">
          ${pills
            .map(
              (p) => `
            <div style="background:rgba(255,255,255,0.92);backdrop-filter:blur(16px);color:#18181B;border-radius:18px;padding:24px 20px;text-align:center;font-family:${typo.headingFamily};font-size:23px;font-weight:800;box-shadow:0 14px 34px rgba(0,0,0,0.22);">
              ${escapeHtml(p)}
            </div>`,
            )
            .join("")}
        </div>
      </div>`;
  } else if (input.layoutKey === "event_night_poster") {
    // Event / Live Night Poster — moody full-bleed atmospheric poster with centered typography & date strip.
    const dateLine = escapeHtml((input.badge || "THIS WEEKEND · LIVE").trim().toUpperCase());
    const headlineLen = input.headline.trim().length;
    const finalPx = headlineLen <= 18 ? 96 : headlineLen <= 32 ? 78 : 64;
    bodyMarkup = `
      <div class="canvas" style="position:relative;color:#FFFFFF;padding:84px 72px;display:flex;flex-direction:column;align-items:center;justify-content:space-between;text-align:center;">
        <img src="${escapeHtml(heroPhoto)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;filter:brightness(0.68);" />
        <div style="position:absolute;inset:0;background:radial-gradient(circle at 50% 50%,rgba(12,12,16,0.28) 0%,rgba(12,12,16,0.72) 100%);"></div>
        <div style="position:relative;z-index:2;font-size:22px;font-weight:800;letter-spacing:0.22em;text-transform:uppercase;color:${accent};border:2px solid ${accent};padding:12px 32px;border-radius:999px;">
          ${dateLine}
        </div>
        <div style="position:relative;z-index:2;max-width:900px;">
          <h1 style="margin:0;font-family:${typo.headingFamily};font-size:${finalPx}px;line-height:0.98;letter-spacing:-0.03em;font-weight:900;text-transform:uppercase;text-shadow:0 8px 36px rgba(0,0,0,0.5);">${headline}</h1>
          ${subheadline ? `<p style="margin:26px auto 0;font-size:28px;line-height:1.4;color:rgba(255,255,255,0.9);max-width:760px;">${subheadline}</p>` : ""}
        </div>
        <div style="position:relative;z-index:2;font-family:${typo.headingFamily};font-size:24px;font-weight:700;letter-spacing:0.18em;text-transform:uppercase;color:rgba(255,255,255,0.85);">
          ${escapeHtml(input.brandName)}
        </div>
      </div>`;
  } else if (input.layoutKey === "big_stat_metric") {
    // Big Stat Metric — oversized hero metric in brand accent colour + crisp explanation + rounded photo/UI strip (LinkedIn / X).
    const statLabel = escapeHtml((input.badge || "3.4×").trim());
    const bg = primary && primary.toUpperCase() !== "#EA5837" ? primary : "#0F172A";
    bodyMarkup = `
      <div class="canvas" style="position:relative;background:${bg};color:#FFFFFF;padding:72px 68px 60px;display:flex;flex-direction:column;justify-content:space-between;gap:30px;">
        <div>
          <div style="font-family:${typo.headingFamily};font-size:152px;line-height:0.92;letter-spacing:-0.04em;font-weight:900;color:${accent};">${statLabel}</div>
          <h1 style="margin:22px 0 0;font-family:${typo.headingFamily};font-size:58px;line-height:1.06;letter-spacing:-0.025em;font-weight:800;color:#FFFFFF;">${headline}</h1>
          ${subheadline ? `<p style="margin:18px 0 0;font-size:26px;line-height:1.45;color:rgba(255,255,255,0.78);max-width:860px;">${subheadline}</p>` : ""}
        </div>
        <div style="position:relative;height:440px;border-radius:24px;overflow:hidden;border:1px solid rgba(255,255,255,0.14);">
          <img src="${escapeHtml(heroPhoto)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;" />
        </div>
      </div>`;
  } else if (input.layoutKey === "myth_vs_fact") {
    // Myth vs. Reality — two-row editorial contrast card (SaaS, clinics, fitness, B2B).
    const mythText = escapeHtml((input.competitorLabel || "You need a £5k/mo agency to look premium online.").trim());
    const factText = subheadline || headline;
    const factBg = primary && primary.toUpperCase() !== "#EA5837" ? primary : "#0F172A";
    bodyMarkup = `
      <div class="canvas" style="position:relative;background:#FFFFFF;display:flex;flex-direction:column;padding:56px;gap:28px;">
        <div style="flex:1;background:#F1F5F9;border-radius:28px;padding:52px 56px;display:flex;flex-direction:column;justify-content:center;gap:20px;border:1px solid #E2E8F0;">
          <span style="align-self:flex-start;background:#FEE2E2;color:#DC2626;font-family:${typo.headingFamily};font-size:22px;font-weight:900;letter-spacing:0.12em;padding:10px 26px;border-radius:999px;">✕ MYTH</span>
          <p style="margin:0;font-family:${typo.headingFamily};font-size:50px;line-height:1.12;letter-spacing:-0.02em;font-weight:800;color:#475569;text-decoration:line-through;text-decoration-color:rgba(220,38,38,0.45);">${mythText}</p>
        </div>
        <div style="flex:1.15;background:${factBg};color:#FFFFFF;border-radius:28px;padding:52px 56px;display:flex;flex-direction:column;justify-content:center;gap:20px;box-shadow:0 24px 60px rgba(15,23,42,0.18);">
          <span style="align-self:flex-start;background:${accent};color:#FFFFFF;font-family:${typo.headingFamily};font-size:22px;font-weight:900;letter-spacing:0.12em;padding:10px 26px;border-radius:999px;">✓ REALITY</span>
          <h1 style="margin:0;font-family:${typo.headingFamily};font-size:54px;line-height:1.1;letter-spacing:-0.025em;font-weight:900;color:#FFFFFF;">${factText}</h1>
          <div style="font-size:22px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:rgba(255,255,255,0.65);margin-top:8px;">${escapeHtml(input.brandName)}</div>
        </div>
      </div>`;
  } else if (input.layoutKey === "tweet_screenshot_card") {
    // Founder X Post Card — viral tweet-style card floating over a subtle brand gradient (zero photo required!).
    const handle = escapeHtml(
      (input.reviewHandle || `@${input.brandName.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 16) || "founder"}`).startsWith("@")
        ? (input.reviewHandle || `@${input.brandName.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 16)}`)
        : `@${input.reviewHandle}`,
    );
    const initial = escapeHtml(input.brandName.trim().charAt(0).toUpperCase() || "B");
    const bgFrom = primary && primary.toUpperCase() !== "#EA5837" ? primary : "#0F172A";
    bodyMarkup = `
      <div class="canvas" style="position:relative;background:linear-gradient(135deg,${bgFrom} 0%,#1E293B 60%,${accent} 145%);padding:72px;display:flex;align-items:center;justify-content:center;">
        <div style="width:100%;background:#FFFFFF;color:#0F1419;border-radius:32px;padding:56px 56px 48px;box-shadow:0 40px 96px rgba(0,0,0,0.34);display:flex;flex-direction:column;gap:30px;">
          <div style="display:flex;align-items:center;gap:20px;">
            <div style="width:82px;height:82px;border-radius:999px;background:${bgFrom};color:#FFFFFF;display:flex;align-items:center;justify-content:center;font-family:${typo.headingFamily};font-size:36px;font-weight:900;">${initial}</div>
            <div>
              <div style="display:flex;align-items:center;gap:10px;font-family:${typo.headingFamily};font-size:30px;font-weight:800;color:#0F1419;">
                <span>${escapeHtml(input.brandName)}</span>
                <span style="width:28px;height:28px;border-radius:999px;background:#1D9BF0;color:#FFFFFF;display:inline-flex;align-items:center;justify-content:center;font-size:17px;font-weight:900;">✓</span>
              </div>
              <div style="font-size:24px;color:#536471;margin-top:2px;">${handle}</div>
            </div>
          </div>
          <h1 style="margin:0;font-family:${typo.headingFamily};font-size:48px;line-height:1.22;letter-spacing:-0.015em;font-weight:700;color:#0F1419;">${headline}</h1>
          ${subheadline ? `<p style="margin:0;font-size:30px;line-height:1.45;color:#334155;">${subheadline}</p>` : ""}
          <div style="padding-top:22px;border-top:1px solid #E2E8F0;display:flex;justify-content:space-between;font-size:22px;font-weight:600;color:#64748B;">
            <span>💬 48</span><span>🔁 132</span><span>❤️ 894</span><span>📊 24.1K</span>
          </div>
        </div>
      </div>`;
  } else if (input.layoutKey === "linkedin_carousel_cover") {
    // LinkedIn Carousel Cover — high-contrast B2B cover slide with category pill, bold display title, Swipe -> indicator & visual strip.
    const tag = escapeHtml((input.badge || "PLAYBOOK").trim().toUpperCase());
    const bg = primary && primary.toUpperCase() !== "#EA5837" ? primary : "#0F172A";
    const headlineLen = input.headline.trim().length;
    const finalPx = headlineLen <= 22 ? 82 : headlineLen <= 38 ? 68 : 56;
    bodyMarkup = `
      <div class="canvas" style="position:relative;background:${bg};color:#FFFFFF;padding:72px 68px 64px;display:flex;flex-direction:column;justify-content:space-between;gap:32px;">
        <div style="display:flex;align-items:center;justify-content:space-between;">
          <span style="background:rgba(255,255,255,0.12);border:1px solid rgba(255,255,255,0.22);color:#FFFFFF;font-family:${typo.headingFamily};font-size:20px;font-weight:800;letter-spacing:0.14em;padding:10px 26px;border-radius:999px;">${tag}</span>
          <span style="font-size:22px;font-weight:700;color:rgba(255,255,255,0.72);">${escapeHtml(input.brandName)}</span>
        </div>
        <div>
          <h1 style="margin:0;font-family:${typo.headingFamily};font-size:${finalPx}px;line-height:1.04;letter-spacing:-0.03em;font-weight:900;color:#FFFFFF;">${headline}</h1>
          ${subheadline ? `<p style="margin:22px 0 0;font-size:27px;line-height:1.42;color:rgba(255,255,255,0.8);max-width:860px;">${subheadline}</p>` : ""}
        </div>
        ${
          input.photoDataUri
            ? `<div style="position:relative;height:380px;border-radius:22px;overflow:hidden;border:1px solid rgba(255,255,255,0.14);">
          <img src="${escapeHtml(heroPhoto)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;" />
        </div>`
            : ""
        }
        <div style="display:flex;align-items:center;justify-content:space-between;">
          <div style="display:flex;gap:10px;">
            <span style="width:42px;height:10px;border-radius:999px;background:${accent};"></span>
            <span style="width:10px;height:10px;border-radius:999px;background:rgba(255,255,255,0.3);"></span>
            <span style="width:10px;height:10px;border-radius:999px;background:rgba(255,255,255,0.3);"></span>
            <span style="width:10px;height:10px;border-radius:999px;background:rgba(255,255,255,0.3);"></span>
          </div>
          <span style="background:${accent};color:#FFFFFF;font-family:${typo.headingFamily};font-size:22px;font-weight:800;padding:12px 28px;border-radius:999px;">Swipe →</span>
        </div>
      </div>`;
  } else if (input.layoutKey === "checklist_problem_solve") {
    // Stop Doing X / Start Doing Y — high-save B2B, fitness, and skincare 2-column contrast card.
    const stopItems = (input.competitorBullets?.filter(Boolean).length
      ? input.competitorBullets.filter(Boolean)
      : ["Guessing what to post", "Spending hours designing", "Inconsistent brand look"]).slice(0, 3);
    const startItems = (input.bullets?.filter(Boolean).length
      ? input.bullets.filter(Boolean)
      : ["Systemised weekly content", "On-brand every post", "Ship in 10 minutes"]).slice(0, 3);
    const headingCol = primary && primary.toUpperCase() !== "#EA5837" ? primary : "#0F172A";
    bodyMarkup = `
      <div class="canvas" style="position:relative;background:#FFFFFF;color:#0F172A;padding:68px 56px;display:flex;flex-direction:column;justify-content:space-between;gap:34px;">
        <h1 style="margin:0;font-family:${typo.headingFamily};font-size:64px;line-height:1.05;letter-spacing:-0.025em;font-weight:900;text-align:center;color:${headingCol};">${headline}</h1>
        <div style="flex:1;display:grid;grid-template-columns:1fr 1fr;gap:24px;">
          <div style="background:#FFF1F2;border:2px solid #FECDD3;border-radius:28px;padding:42px 34px;display:flex;flex-direction:column;gap:28px;">
            <div style="font-family:${typo.headingFamily};font-size:28px;font-weight:900;letter-spacing:0.1em;color:#E11D48;">STOP DOING</div>
            ${stopItems
              .map(
                (s) => `
              <div style="display:flex;align-items:flex-start;gap:14px;font-size:28px;line-height:1.3;font-weight:700;color:#881337;">
                <span style="color:#E11D48;flex-shrink:0;">✕</span>
                <span>${escapeHtml(s)}</span>
              </div>`,
              )
              .join("")}
          </div>
          <div style="background:#ECFDF5;border:2px solid #A7F3D0;border-radius:28px;padding:42px 34px;display:flex;flex-direction:column;gap:28px;">
            <div style="font-family:${typo.headingFamily};font-size:28px;font-weight:900;letter-spacing:0.1em;color:#059669;">START DOING</div>
            ${startItems
              .map(
                (s) => `
              <div style="display:flex;align-items:flex-start;gap:14px;font-size:28px;line-height:1.3;font-weight:700;color:#064E3B;">
                <span style="color:#059669;flex-shrink:0;">✓</span>
                <span>${escapeHtml(s)}</span>
              </div>`,
              )
              .join("")}
          </div>
        </div>
        <div style="text-align:center;font-family:${typo.headingFamily};font-size:22px;font-weight:800;letter-spacing:0.16em;text-transform:uppercase;color:#64748B;">${escapeHtml(input.brandName)}</div>
      </div>`;
  } else if (input.layoutKey === "faq_answer_card") {
    // Quick Answer Card — bold question pill at top + crisp authoritative answer card (local services, clinics, SaaS).
    const bg = primary && primary.toUpperCase() !== "#EA5837" ? primary : "#18181B";
    const answerText = subheadline || escapeHtml(`With ${input.brandName}, you get clear upfront answers, zero hidden steps, and fast turnaround from day one.`);
    bodyMarkup = `
      <div class="canvas" style="position:relative;background:#F8FAFC;color:#0F172A;padding:72px 64px;display:flex;flex-direction:column;justify-content:center;gap:34px;">
        <div style="background:${bg};color:#FFFFFF;border-radius:30px 30px 30px 8px;padding:44px 48px;box-shadow:0 22px 54px rgba(15,23,42,0.16);">
          <div style="font-size:19px;font-weight:800;letter-spacing:0.14em;text-transform:uppercase;color:${accent};margin-bottom:14px;">MOST ASKED QUESTION</div>
          <h1 style="margin:0;font-family:${typo.headingFamily};font-size:54px;line-height:1.1;letter-spacing:-0.02em;font-weight:900;color:#FFFFFF;">“${headline}”</h1>
        </div>
        <div style="background:#FFFFFF;border:2px solid #E2E8F0;border-left:8px solid ${accent};border-radius:26px;padding:48px 50px;box-shadow:0 18px 44px rgba(15,23,42,0.06);">
          <div style="font-size:19px;font-weight:800;letter-spacing:0.14em;text-transform:uppercase;color:#64748B;margin-bottom:16px;">THE SHORT ANSWER</div>
          <p style="margin:0;font-size:32px;line-height:1.45;font-weight:600;color:#1E293B;">${answerText}</p>
        </div>
        <div style="text-align:right;font-family:${typo.headingFamily};font-size:22px;font-weight:800;letter-spacing:0.14em;text-transform:uppercase;color:#64748B;">${escapeHtml(input.brandName)}</div>
      </div>`;
  } else if (input.layoutKey === "testimonial_grid_duo") {
    // Double Review Proof — hero photo backdrop with two staggered crisp 5-star mini review cards.
    const reviews = (input.bullets ?? []).map((b) => b.trim()).filter(Boolean);
    const r1 = escapeHtml(reviews[0] || subheadline || `Hands down our favourite spot — every single detail is consistently 10/10.`);
    const r2 = escapeHtml(reviews[1] || `Warmest team and genuinely the best quality locally. Already booked again!`);
    bodyMarkup = `
      <div class="canvas" style="position:relative;padding:64px 58px;display:flex;flex-direction:column;justify-content:space-between;">
        <img src="${escapeHtml(heroPhoto)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;" />
        <div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(14,14,18,0.68) 0%,rgba(14,14,18,0.16) 40%,rgba(14,14,18,0.58) 100%);"></div>
        <div style="position:relative;z-index:2;text-align:center;">
          <h1 style="margin:0;font-family:${typo.headingFamily};font-size:66px;line-height:1.05;letter-spacing:-0.025em;font-weight:900;color:#FFFFFF;text-shadow:0 4px 24px rgba(0,0,0,0.4);">${headline}</h1>
        </div>
        <div style="position:relative;z-index:2;display:flex;flex-direction:column;gap:22px;">
          <div style="align-self:flex-start;width:86%;background:rgba(255,255,255,0.96);color:#18181B;border-radius:24px;padding:34px 38px;box-shadow:0 24px 54px rgba(0,0,0,0.28);">
            <div style="color:#F59E0B;font-size:28px;letter-spacing:4px;margin-bottom:10px;">★★★★★</div>
            <p style="margin:0;font-size:26px;line-height:1.38;font-weight:600;color:#1F2937;">“${r1}”</p>
          </div>
          <div style="align-self:flex-end;width:86%;background:rgba(255,255,255,0.96);color:#18181B;border-radius:24px;padding:34px 38px;box-shadow:0 24px 54px rgba(0,0,0,0.28);">
            <div style="color:#F59E0B;font-size:28px;letter-spacing:4px;margin-bottom:10px;">★★★★★</div>
            <p style="margin:0;font-size:26px;line-height:1.38;font-weight:600;color:#1F2937;">“${r2}”</p>
          </div>
        </div>
      </div>`;
  } else if (input.layoutKey === "pricing_tier_spotlight") {
    // Transparent Offer Card — top hero photo + crisp offer/package summary + 3 included perks (gyms, salons, SaaS).
    const perks = (input.bullets ?? []).map((b) => b.trim()).filter(Boolean).slice(0, 3);
    const list = perks.length ? perks : ["No lock-in contract", "Priority booking included", "Ready from day one"];
    const tag = escapeHtml((input.badge || "MOST POPULAR").trim().toUpperCase());
    const headingCol = primary && primary.toUpperCase() !== "#EA5837" ? primary : "#0F172A";
    bodyMarkup = `
      <div class="canvas" style="position:relative;background:#F8FAFC;color:#0F172A;padding:52px;display:flex;flex-direction:column;gap:28px;">
        <div style="position:relative;height:460px;border-radius:26px;overflow:hidden;box-shadow:0 18px 44px rgba(15,23,42,0.12);">
          <img src="${escapeHtml(heroPhoto)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;" />
        </div>
        <div style="flex:1;background:#FFFFFF;border:2px solid #E2E8F0;border-radius:28px;padding:44px 48px;display:flex;flex-direction:column;justify-content:space-between;box-shadow:0 20px 50px rgba(15,23,42,0.06);">
          <div>
            <span style="display:inline-block;background:${accent};color:#FFFFFF;font-family:${typo.headingFamily};font-size:18px;font-weight:800;letter-spacing:0.12em;padding:8px 22px;border-radius:999px;margin-bottom:16px;">${tag}</span>
            <h1 style="margin:0;font-family:${typo.headingFamily};font-size:56px;line-height:1.06;letter-spacing:-0.025em;font-weight:900;color:${headingCol};">${headline}</h1>
            ${subheadline ? `<p style="margin:12px 0 0;font-size:24px;line-height:1.4;color:#475569;">${subheadline}</p>` : ""}
          </div>
          <div style="display:flex;flex-direction:column;gap:14px;padding-top:20px;border-top:1px solid #E2E8F0;">
            ${list
              .map(
                (p) => `
              <div style="display:flex;align-items:center;gap:14px;font-size:25px;font-weight:700;color:#1E293B;">
                <span style="width:28px;height:28px;border-radius:999px;background:${accent};color:#FFFFFF;display:inline-flex;align-items:center;justify-content:center;font-size:16px;flex-shrink:0;">✓</span>
                <span>${escapeHtml(p)}</span>
              </div>`,
              )
              .join("")}
          </div>
        </div>
      </div>`;
  } else if (input.layoutKey === "minimal_typographic_bold") {
    // Pure Type Statement — zero-photo-needed high-impact typographic poster on deep brand colour.
    const bg = primary && primary.toUpperCase() !== "#EA5837" ? primary : "#141418";
    const headlineLen = input.headline.trim().length;
    const finalPx = headlineLen <= 22 ? 98 : headlineLen <= 40 ? 78 : 64;
    bodyMarkup = `
      <div class="canvas" style="position:relative;background:${bg};color:#FFFFFF;padding:96px 84px;display:flex;flex-direction:column;justify-content:space-between;">
        <div style="width:72px;height:6px;border-radius:999px;background:${accent};"></div>
        <div>
          <h1 style="margin:0;font-family:${typo.headingFamily};font-size:${finalPx}px;line-height:1.02;letter-spacing:-0.03em;font-weight:900;color:#FFFFFF;">${headline}</h1>
          ${subheadline ? `<p style="margin:32px 0 0;font-size:30px;line-height:1.45;color:rgba(255,255,255,0.78);max-width:860px;">${subheadline}</p>` : ""}
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;padding-top:32px;border-top:1px solid rgba(255,255,255,0.16);">
          <span style="font-family:${typo.headingFamily};font-size:24px;font-weight:800;letter-spacing:0.18em;text-transform:uppercase;color:rgba(255,255,255,0.85);">${escapeHtml(input.brandName)}</span>
          <span style="width:16px;height:16px;border-radius:999px;background:${accent};"></span>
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
