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
  photoDataUri?: string | null;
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

function safeHex(value: string | undefined, fallback: string): string {
  const trimmed = (value ?? "").trim();
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(trimmed)
    ? trimmed
    : fallback;
}

/**
 * Generates self-contained 1080x1350 (4:5) or 1080x1920 (9:16) HTML/CSS
 * for BrandForge Studio Static Ad formats.
 */
export function buildStaticAdHtml(input: StaticAdHtmlInput): string {
  const height = input.aspectRatio === "9:16" ? 1920 : 1350;
  const accent = safeHex(input.accentColor, "#EA5837");
  const primary = safeHex(input.primaryColor, "#18181B");
  const fontUrl = input.tiktokFontUrl?.trim() || "/fonts/TikTokSans.ttf";

  const brand = escapeHtml(input.brandName.trim() || "Brand");
  const badge = escapeHtml(input.badge.trim().toUpperCase());
  const headline = escapeHtml(input.headline.trim());
  const subheadline = escapeHtml(input.subheadline.trim());
  const cta = escapeHtml(input.cta.trim());
  const bullets = input.bullets
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 4);

  let bodyMarkup = "";

  if (input.layoutKey === "us_vs_them") {
    const usRows = (
      bullets.length
        ? bullets
        : [
            "Set up in minutes",
            "Consistent quality every time",
            "Clear, honest pricing",
          ]
    )
      .map(
        (b) => `
        <div style="display:flex;align-items:flex-start;gap:18px;padding:22px 24px;border-radius:20px;background:#FFFFFF;border:2px solid rgba(24,24,27,0.08);">
          <span style="width:36px;height:36px;border-radius:999px;background:${accent};color:#fff;display:flex;align-items:center;justify-content:center;font-size:20px;font-weight:800;flex-shrink:0;">✓</span>
          <span style="font-size:27px;line-height:1.35;font-weight:600;color:#18181B;">${escapeHtml(b)}</span>
        </div>`,
      )
      .join("");

    const themRows = [
      "Hours of manual guesswork",
      "Inconsistent, hit-or-miss results",
      "Hidden fees & bloated tools",
    ]
      .slice(0, Math.max(3, bullets.length))
      .map(
        (b) => `
        <div style="display:flex;align-items:flex-start;gap:18px;padding:22px 24px;border-radius:20px;background:rgba(24,24,27,0.04);border:2px solid rgba(24,24,27,0.06);">
          <span style="width:36px;height:36px;border-radius:999px;background:#E4E4E7;color:#71717A;display:flex;align-items:center;justify-content:center;font-size:20px;font-weight:800;flex-shrink:0;">✕</span>
          <span style="font-size:26px;line-height:1.35;font-weight:500;color:#71717A;">${escapeHtml(b)}</span>
        </div>`,
      )
      .join("");

    bodyMarkup = `
      <div class="canvas" style="background:#FAF9F7;color:#18181B;padding:86px 72px;display:flex;flex-direction:column;">
        <div style="display:flex;align-items:center;justify-content:space-between;">
          <span style="background:#FFF3EF;color:${accent};padding:12px 24px;border-radius:999px;font-size:22px;font-weight:800;letter-spacing:0.1em;">${badge || "US VS. THEM"}</span>
          <span style="font-size:26px;font-weight:700;color:#52525B;">${brand}</span>
        </div>
        <h1 style="margin:42px 0 18px;font-size:72px;line-height:1.08;letter-spacing:-0.03em;font-weight:800;">${headline}</h1>
        ${subheadline ? `<p style="margin:0 0 46px;font-size:30px;line-height:1.4;color:#52525B;">${subheadline}</p>` : ""}
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:28px;flex:1;align-content:center;">
          <div style="background:#FFF3EF;border:2px solid ${accent};border-radius:30px;padding:30px;display:flex;flex-direction:column;gap:18px;">
            <div style="font-size:32px;font-weight:800;color:${accent};padding-bottom:10px;border-bottom:2px solid rgba(234,88,55,0.2);">${brand}</div>
            ${usRows}
          </div>
          <div style="background:#F3F1EC;border:2px solid rgba(24,24,27,0.08);border-radius:30px;padding:30px;display:flex;flex-direction:column;gap:18px;">
            <div style="font-size:32px;font-weight:700;color:#71717A;padding-bottom:10px;border-bottom:2px solid rgba(24,24,27,0.08);">The old way</div>
            ${themRows}
          </div>
        </div>
        ${
          cta
            ? `<div style="margin-top:44px;display:flex;justify-content:center;">
                <span style="background:${primary};color:#FFFFFF;padding:24px 52px;border-radius:18px;font-size:28px;font-weight:700;">${cta} →</span>
              </div>`
            : ""
        }
      </div>`;
  } else if (input.layoutKey === "product_callouts") {
    const pills = (
      bullets.length
        ? bullets
        : ["Thoughtful materials", "Ready in seconds", "Made for daily use"]
    )
      .slice(0, 3)
      .map(
        (b, idx) => `
        <div style="display:flex;align-items:center;gap:18px;background:#FFFFFF;border:2px solid rgba(24,24,27,0.1);border-radius:20px;padding:22px 28px;box-shadow:0 10px 28px rgba(24,24,27,0.06);">
          <span style="width:42px;height:42px;border-radius:12px;background:${accent};color:#fff;display:flex;align-items:center;justify-content:center;font-size:22px;font-weight:800;flex-shrink:0;">0${idx + 1}</span>
          <span style="font-size:28px;font-weight:700;color:#18181B;">${escapeHtml(b)}</span>
        </div>`,
      )
      .join("");

    bodyMarkup = `
      <div class="canvas" style="background:#FAF9F7;color:#18181B;padding:84px 74px;display:flex;flex-direction:column;">
        <div style="display:flex;align-items:center;justify-content:space-between;">
          <span style="font-size:24px;font-weight:800;letter-spacing:0.12em;color:${accent};">${badge || "PRODUCT SPOTLIGHT"}</span>
          <span style="font-size:26px;font-weight:700;color:#18181B;">${brand}</span>
        </div>
        <h1 style="margin:34px 0 16px;font-size:74px;line-height:1.06;letter-spacing:-0.03em;font-weight:800;">${headline}</h1>
        ${subheadline ? `<p style="margin:0 0 38px;font-size:29px;line-height:1.4;color:#52525B;">${subheadline}</p>` : ""}
        <div style="position:relative;flex:1;min-height:420px;border-radius:32px;overflow:hidden;border:2px solid rgba(24,24,27,0.09);background:linear-gradient(135deg,#F3F1EC,#E6E1D6);display:flex;align-items:center;justify-content:center;">
          ${
            input.photoDataUri
              ? `<img src="${input.photoDataUri}" alt="" style="width:100%;height:100%;object-fit:cover;" />`
              : `<div style="text-align:center;padding:48px;">
                  <div style="width:140px;height:140px;margin:0 auto 24px;border-radius:36px;background:${primary};color:#FFFFFF;display:flex;align-items:center;justify-content:center;font-size:64px;font-weight:800;">${brand.slice(0, 1).toUpperCase()}</div>
                  <div style="font-size:32px;font-weight:700;color:#18181B;">${brand}</div>
                  <div style="font-size:22px;color:#71717A;margin-top:8px;">Your real brand photo fills this frame on generate</div>
                </div>`
          }
        </div>
        <div style="margin-top:32px;display:flex;flex-direction:column;gap:16px;">
          ${pills}
        </div>
        ${
          cta
            ? `<div style="margin-top:34px;display:flex;align-items:center;justify-content:space-between;padding-top:26px;border-top:2px solid rgba(24,24,27,0.09);">
                <span style="font-size:26px;font-weight:700;color:#52525B;">${brand}</span>
                <span style="background:${accent};color:#FFFFFF;padding:18px 38px;border-radius:14px;font-size:26px;font-weight:700;">${cta}</span>
              </div>`
            : ""
        }
      </div>`;
  } else if (input.layoutKey === "review_card") {
    bodyMarkup = `
      <div class="canvas" style="background:#FAF9F7;color:#18181B;padding:92px 80px;display:flex;flex-direction:column;justify-content:space-between;">
        <div style="display:flex;align-items:center;justify-content:space-between;">
          <span style="font-size:24px;font-weight:800;letter-spacing:0.12em;color:${accent};">${badge || "CUSTOMER NOTE"}</span>
          <span style="font-size:34px;letter-spacing:6px;color:#F59E0B;">★★★★★</span>
        </div>
        <div style="background:#FFFFFF;border:2px solid rgba(24,24,27,0.09);border-radius:34px;padding:64px 58px;box-shadow:0 24px 60px rgba(24,24,27,0.07);">
          <div style="font-family:'Instrument Serif',Georgia,serif;font-size:96px;line-height:0.6;color:${accent};margin-bottom:24px;">“</div>
          <h1 style="margin:0;font-family:'Instrument Serif',Georgia,serif;font-size:74px;line-height:1.14;font-weight:400;color:#18181B;">${headline}</h1>
          ${subheadline ? `<p style="margin:38px 0 0;font-size:28px;line-height:1.45;color:#52525B;font-weight:500;">— ${subheadline}</p>` : ""}
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;padding-top:28px;border-top:2px solid rgba(24,24,27,0.09);">
          <div>
            <div style="font-size:30px;font-weight:800;color:#18181B;">${brand}</div>
            <div style="font-size:22px;color:#71717A;margin-top:4px;">Verified customer highlight</div>
          </div>
          ${
            cta
              ? `<span style="background:${primary};color:#FFFFFF;padding:20px 40px;border-radius:14px;font-size:26px;font-weight:700;">${cta}</span>`
              : ""
          }
        </div>
      </div>`;
  } else {
    // bold_offer
    const chips = bullets
      .slice(0, 3)
      .map(
        (b) =>
          `<span style="background:rgba(255,255,255,0.12);border:1.5px solid rgba(255,255,255,0.2);color:#FFFFFF;padding:14px 26px;border-radius:999px;font-size:24px;font-weight:600;">${escapeHtml(b)}</span>`,
      )
      .join("");

    bodyMarkup = `
      <div class="canvas" style="background:${primary};color:#FFFFFF;padding:96px 84px;display:flex;flex-direction:column;justify-content:space-between;position:relative;">
        <div style="position:absolute;top:-180px;right:-140px;width:540px;height:540px;border-radius:999px;background:${accent};opacity:0.22;filter:blur(70px);"></div>
        <div style="position:relative;z-index:2;display:flex;align-items:center;justify-content:space-between;">
          <span style="background:${accent};color:#FFFFFF;padding:14px 28px;border-radius:999px;font-size:23px;font-weight:800;letter-spacing:0.12em;">${badge || "NEW RELEASE"}</span>
          <span style="font-size:28px;font-weight:700;color:rgba(255,255,255,0.8);">${brand}</span>
        </div>
        <div style="position:relative;z-index:2;margin:auto 0;">
          <h1 style="margin:0;font-size:94px;line-height:1.03;letter-spacing:-0.035em;font-weight:800;">${headline}</h1>
          ${subheadline ? `<p style="margin:34px 0 0;font-size:34px;line-height:1.42;color:rgba(255,255,255,0.78);max-width:820px;">${subheadline}</p>` : ""}
          ${chips ? `<div style="margin-top:44px;display:flex;flex-wrap:wrap;gap:14px;">${chips}</div>` : ""}
        </div>
        <div style="position:relative;z-index:2;display:flex;align-items:center;justify-content:space-between;padding-top:34px;border-top:2px solid rgba(255,255,255,0.14);">
          <span style="font-size:28px;font-weight:700;color:rgba(255,255,255,0.85);">${brand}</span>
          ${
            cta
              ? `<span style="background:#FFFFFF;color:#18181B;padding:22px 44px;border-radius:16px;font-size:28px;font-weight:800;">${cta} →</span>`
              : ""
          }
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
    <link href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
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
        font-family: "TikTok Sans", "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif;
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
