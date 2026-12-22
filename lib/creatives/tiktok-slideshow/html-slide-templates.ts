import type { TikTokSlideRole, TikTokSlideshowVisualMode } from "./types";

export type HtmlTikTokSlideInput = {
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
  photoDataUri?: string | null;
  logoDataUri?: string | null;
  aspectRatio?: "9:16" | "4:5";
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

function safeHex(value: string | null | undefined, fallback: string): string {
  const trimmed = (value ?? "").trim();
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(trimmed)
    ? trimmed
    : fallback;
}

function progressBarHtml(
  slideNumber: number,
  totalSlides: number,
  activeColor: string,
  trackColor: string,
): string {
  const segments = Array.from({ length: totalSlides }, (_, idx) => {
    const color = idx < slideNumber ? activeColor : trackColor;
    return `<span style="flex:1;height:8px;border-radius:999px;background:${color};"></span>`;
  }).join("");
  return `<div style="display:flex;gap:12px;width:100%;">${segments}</div>`;
}

/**
 * Generates self-contained 1080x1920 Canva-grade HTML/CSS markup for all 10
 * TikTok Photo Mode visual styles.
 */
export function buildTikTokSlideHtml(input: HtmlTikTokSlideInput): string {
  const primary = safeHex(input.colors.primary, "#18181B");
  const accent = safeHex(input.colors.accent, "#EA5837");
  const dark = safeHex(input.colors.dark, "#141318");
  const light = safeHex(input.colors.light, "#FAF8F5");

  const kicker = escapeHtml((input.kicker ?? "").trim().toUpperCase());
  const headline = escapeHtml(input.headline.trim());
  const supporting = escapeHtml((input.supportingCopy ?? "").trim());
  const ctaText = escapeHtml((input.callToAction ?? "").trim());
  const brandName = escapeHtml(input.brandName.trim() || "Brand");
  const isLast = input.slideNumber >= input.totalSlides || input.role === "cta";
  const padSlide = `${String(input.slideNumber).padStart(2, "0")} / ${String(input.totalSlides).padStart(2, "0")}`;

  const photoBg = input.photoDataUri
    ? `<img src="${input.photoDataUri}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;" />`
    : "";
  const logoHtml = input.logoDataUri
    ? `<img src="${input.logoDataUri}" alt="${brandName}" style="max-height:48px;max-width:180px;object-fit:contain;" />`
    : `<span style="font-weight:700;font-size:28px;letter-spacing:-0.02em;">${brandName}</span>`;

  let bodyMarkup = "";

  if (input.visualMode === "whatsapp_chat") {
    const isOutgoing = ["insight", "solution", "cta"].includes(input.role);
    bodyMarkup = `
      <div class="slide" style="background:#EFEAE2;background-image:radial-gradient(rgba(17,27,33,0.045) 1.5px,transparent 1.5px);background-size:28px 28px;color:#111B21;display:flex;flex-direction:column;font-family:-apple-system,BlinkMacSystemFont,'SF Pro Text','Plus Jakarta Sans',sans-serif;">
        <!-- iOS Status Bar + Modern WhatsApp Header -->
        <div style="background:rgba(246,246,246,0.96);border-bottom:1.5px solid rgba(0,0,0,0.08);padding:52px 48px 26px;">
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:26px;font-weight:700;color:#111B21;margin-bottom:26px;">
            <span>9:41</span>
            <div style="display:flex;align-items:center;gap:14px;font-size:22px;">
              <span>•••</span>
              <span>5G</span>
              <span style="display:inline-block;width:42px;height:20px;border:2.5px solid #111B21;border-radius:6px;padding:2px;"><span style="display:block;width:78%;height:100%;background:#111B21;border-radius:2px;"></span></span>
            </div>
          </div>
          <div style="display:flex;align-items:center;justify-content:space-between;">
            <div style="display:flex;align-items:center;gap:20px;">
              <span style="font-size:44px;font-weight:400;color:#007AFF;line-height:1;">‹</span>
              <div style="width:68px;height:68px;border-radius:999px;background:#18181B;color:#FFFFFF;display:flex;align-items:center;justify-content:center;font-size:28px;font-weight:700;">${brandName.slice(0, 1).toUpperCase()}</div>
              <div>
                <div style="font-size:32px;font-weight:700;color:#111B21;letter-spacing:-0.01em;">${brandName}</div>
                <div style="font-size:22px;color:#667781;">online</div>
              </div>
            </div>
            <div style="display:flex;align-items:center;gap:28px;color:#007AFF;font-size:30px;font-weight:500;">
              <span>📹</span>
              <span>📞</span>
            </div>
          </div>
        </div>

        <!-- Chat Thread -->
        <div style="flex:1;display:flex;flex-direction:column;justify-content:center;gap:22px;padding:48px 44px;">
          <div style="align-self:center;background:rgba(255,255,255,0.88);color:#54656F;padding:10px 24px;border-radius:14px;font-size:22px;font-weight:600;box-shadow:0 1px 4px rgba(0,0,0,0.06);">
            Today
          </div>
          <div style="align-self:${isOutgoing ? "flex-end" : "flex-start"};max-width:82%;background:${isOutgoing ? "#D9FDD3" : "#FFFFFF"};padding:26px 32px 20px;border-radius:24px;border-bottom-${isOutgoing ? "right" : "left"}-radius:6px;box-shadow:0 2px 10px rgba(17,27,33,0.07);">
            <p style="margin:0;font-size:42px;font-weight:400;line-height:1.3;color:#111B21;">${headline}</p>
            <div style="margin-top:10px;text-align:right;font-size:21px;color:#667781;">11:4${input.slideNumber} ${isOutgoing ? '<span style="color:#53BDEB;font-weight:700;">✓✓</span>' : ""}</div>
          </div>
          ${
            supporting
              ? `<div style="align-self:${isOutgoing ? "flex-start" : "flex-end"};max-width:78%;background:${isOutgoing ? "#FFFFFF" : "#D9FDD3"};padding:24px 30px 18px;border-radius:24px;border-bottom-${isOutgoing ? "left" : "right"}-radius:6px;box-shadow:0 2px 10px rgba(17,27,33,0.06);">
                  <p style="margin:0;font-size:34px;font-weight:400;line-height:1.34;color:#111B21;">${supporting}</p>
                  <div style="margin-top:10px;text-align:right;font-size:20px;color:#667781;">11:4${Math.min(9, input.slideNumber + 1)} <span style="color:#53BDEB;font-weight:700;">✓✓</span></div>
                </div>`
              : ""
          }
          ${
            input.photoDataUri
              ? `<div style="align-self:${isOutgoing ? "flex-end" : "flex-start"};width:74%;background:${isOutgoing ? "#D9FDD3" : "#FFFFFF"};padding:12px;border-radius:24px;box-shadow:0 4px 18px rgba(17,27,33,0.08);">
                  <img src="${input.photoDataUri}" alt="" style="width:100%;height:500px;object-fit:cover;border-radius:16px;display:block;" />
                </div>`
              : ""
          }
        </div>

        <!-- iOS WhatsApp Input Bar -->
        <div style="background:#F6F6F6;border-top:1.5px solid rgba(0,0,0,0.07);padding:22px 36px 84px;display:flex;align-items:center;gap:20px;">
          <span style="font-size:44px;color:#007AFF;font-weight:300;line-height:1;">+</span>
          <div style="flex:1;background:#FFFFFF;border:1.5px solid rgba(0,0,0,0.08);border-radius:999px;padding:18px 30px;font-size:26px;color:#8E8E93;">
            ${isLast && ctaText ? ctaText : "Message"}
          </div>
          <div style="width:64px;height:64px;border-radius:999px;background:#25D366;color:#FFFFFF;display:flex;align-items:center;justify-content:center;font-size:28px;font-weight:700;">↑</div>
        </div>
      </div>`;
  } else if (input.visualMode === "ai_chat_answer") {
    bodyMarkup = `
      <div class="slide" style="background:#FFFFFF;color:#18181B;display:flex;flex-direction:column;padding:108px 68px 150px;">
        ${progressBarHtml(input.slideNumber, input.totalSlides, "#18181B", "rgba(24,24,27,0.12)")}
        <div style="margin-top:34px;display:flex;justify-content:space-between;align-items:center;padding-bottom:24px;border-bottom:1px solid rgba(24,24,27,0.08);">
          <span style="font-size:28px;font-weight:700;color:#18181B;">AI Assistant</span>
          <span style="font-size:24px;font-weight:600;color:#71717A;">${padSlide}</span>
        </div>
        <div style="margin-top:46px;align-self:flex-end;max-width:82%;background:#F4F4F5;border-radius:30px;padding:26px 34px;">
          <p style="margin:0;font-size:30px;line-height:1.38;color:#27272A;font-weight:500;">${kicker || `What helps with ${brandName}?`}</p>
        </div>
        <div style="margin-top:44px;flex:1;display:flex;flex-direction:column;">
          <h1 style="margin:0;font-size:62px;font-weight:800;line-height:1.18;letter-spacing:-0.025em;color:#18181B;">${headline}</h1>
          ${supporting ? `<p style="margin:28px 0 0;font-size:36px;line-height:1.45;color:#3F3F46;font-weight:400;">${supporting}</p>` : ""}
          ${
            input.photoDataUri
              ? `<div style="margin-top:auto;padding-top:36px;">
                  <div style="height:640px;border-radius:30px;overflow:hidden;border:1px solid rgba(24,24,27,0.1);background:#FAFAFA;">
                    <img src="${input.photoDataUri}" alt="" style="width:100%;height:100%;object-fit:cover;" />
                  </div>
                </div>`
              : `<div style="margin-top:auto;"></div>`
          }
        </div>
        <div style="margin-top:36px;padding-top:28px;border-top:1px solid rgba(24,24,27,0.08);display:flex;justify-content:space-between;align-items:center;">
          ${logoHtml}
          ${
            isLast && ctaText
              ? `<span style="background:${accent};color:#fff;padding:20px 40px;border-radius:999px;font-size:30px;font-weight:800;">${ctaText}</span>`
              : `<span style="font-size:28px;font-weight:700;color:#52525B;">Swipe →</span>`
          }
        </div>
      </div>`;
  } else if (input.visualMode === "plain_text_highlight") {
    const words = headline.split(" ");
    const splitPoint = Math.max(2, Math.floor(words.length * 0.55));
    const firstPart = words.slice(0, splitPoint).join(" ");
    const accentPart = words.slice(splitPoint).join(" ");
    bodyMarkup = `
      <div class="slide" style="background:#FFFFFF;color:#18181B;display:flex;flex-direction:column;padding:112px 76px 156px;">
        ${progressBarHtml(input.slideNumber, input.totalSlides, accent, "rgba(24,24,27,0.1)")}
        <div style="margin-top:34px;display:flex;justify-content:space-between;align-items:center;">
          <span style="font-size:24px;font-weight:700;color:#71717A;letter-spacing:0.1em;">${kicker || brandName}</span>
          <span style="font-size:24px;font-weight:700;color:#A1A1AA;">${padSlide}</span>
        </div>
        <div style="flex:1;display:flex;flex-direction:column;justify-content:center;">
          <h1 style="margin:0;font-size:88px;font-weight:800;line-height:1.12;letter-spacing:-0.035em;color:#18181B;">
            ${firstPart} <span style="color:${accent};">${accentPart}</span>
          </h1>
          ${supporting ? `<p style="margin:40px 0 0;font-size:40px;line-height:1.4;color:#3F3F46;font-weight:500;">${supporting}</p>` : ""}
          <p style="margin:48px 0 0;font-size:36px;font-weight:800;color:#18181B;">${brandName}.</p>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;">
          ${logoHtml}
          ${
            isLast && ctaText
              ? `<span style="background:${accent};color:#fff;padding:22px 44px;border-radius:999px;font-size:32px;font-weight:800;">${ctaText}</span>`
              : `<span style="font-size:28px;font-weight:800;color:${accent};">Swipe →</span>`
          }
        </div>
      </div>`;
  } else if (input.visualMode === "email_screenshot") {
    bodyMarkup = `
      <div class="slide" style="background:#F2F2F7;color:#1C1C1E;display:flex;flex-direction:column;padding:108px 60px 150px;">
        ${progressBarHtml(input.slideNumber, input.totalSlides, "#2563EB", "rgba(28,28,30,0.12)")}
        <div style="margin-top:30px;display:flex;justify-content:space-between;align-items:center;color:#2563EB;font-size:28px;font-weight:600;">
          <span>‹ Inbox</span>
          <span style="color:#8E8E93;font-size:24px;">${padSlide}</span>
        </div>
        <div style="margin-top:32px;flex:1;background:#FFFFFF;border-radius:32px;padding:52px 48px;box-shadow:0 18px 48px rgba(0,0,0,0.06);display:flex;flex-direction:column;">
          <div style="display:flex;align-items:center;gap:22px;padding-bottom:32px;border-bottom:1px solid rgba(28,28,30,0.09);">
            <div style="width:76px;height:76px;border-radius:999px;background:${primary};color:#FFFFFF;display:flex;align-items:center;justify-content:center;font-size:32px;font-weight:800;">${brandName.slice(0, 1).toUpperCase()}</div>
            <div style="flex:1;">
              <div style="font-size:32px;font-weight:700;color:#18181B;">${brandName}</div>
              <div style="font-size:24px;color:#71717A;margin-top:4px;">To: You · Just now</div>
            </div>
          </div>
          <div style="margin-top:34px;font-size:24px;font-weight:700;letter-spacing:0.08em;color:#2563EB;">${kicker || "SUBJECT"}</div>
          <h1 style="margin:18px 0 0;font-size:62px;font-weight:800;line-height:1.16;letter-spacing:-0.025em;color:#18181B;">${headline}</h1>
          ${supporting ? `<p style="margin:28px 0 0;font-size:34px;line-height:1.45;color:#3F3F46;">${supporting}</p>` : ""}
          ${
            input.photoDataUri
              ? `<div style="margin-top:auto;padding-top:34px;">
                  <div style="height:560px;border-radius:22px;overflow:hidden;border:1px solid rgba(28,28,30,0.08);">
                    <img src="${input.photoDataUri}" alt="" style="width:100%;height:100%;object-fit:cover;" />
                  </div>
                </div>`
              : `<div style="margin-top:auto;"></div>`
          }
        </div>
        <div style="margin-top:32px;display:flex;justify-content:space-between;align-items:center;">
          <span style="font-size:26px;font-weight:600;color:#71717A;">${brandName}</span>
          ${
            isLast && ctaText
              ? `<span style="background:${accent};color:#fff;padding:20px 40px;border-radius:999px;font-size:30px;font-weight:800;">${ctaText}</span>`
              : `<span style="color:#2563EB;font-size:28px;font-weight:700;">Next message →</span>`
          }
        </div>
      </div>`;
  } else if (input.visualMode === "three_signs_list") {
    bodyMarkup = `
      <div class="slide" style="background:#FAF9F7;color:#18181B;display:flex;flex-direction:column;padding:108px 68px 150px;">
        ${progressBarHtml(input.slideNumber, input.totalSlides, accent, "rgba(24,24,27,0.12)")}
        <div style="margin-top:40px;display:flex;align-items:center;justify-content:space-between;">
          <span style="background:${accent};color:#FFFFFF;padding:12px 28px;border-radius:14px;font-size:24px;font-weight:800;letter-spacing:0.08em;">${kicker || "3 SIGNS"}</span>
          <span style="font-size:24px;font-weight:700;color:#71717A;">${padSlide}</span>
        </div>
        <div style="margin-top:36px;display:flex;align-items:flex-start;gap:28px;">
          <div style="width:96px;height:96px;border-radius:999px;background:${accent};color:#FFFFFF;display:flex;align-items:center;justify-content:center;font-size:46px;font-weight:900;flex-shrink:0;">${input.slideNumber}</div>
          <h1 style="margin:0;font-size:66px;font-weight:800;line-height:1.14;letter-spacing:-0.03em;color:#18181B;">${headline}</h1>
        </div>
        ${supporting ? `<p style="margin:30px 0 0 124px;font-size:34px;line-height:1.42;color:#52525B;font-weight:500;">${supporting}</p>` : ""}
        <div style="margin-top:auto;padding-top:42px;">
          ${
            input.photoDataUri
              ? `<div style="height:680px;border-radius:32px;overflow:hidden;border:2px solid rgba(24,24,27,0.08);background:#FFFFFF;">
                  <img src="${input.photoDataUri}" alt="" style="width:100%;height:100%;object-fit:cover;" />
                </div>`
              : `<div style="border-radius:32px;border:2px solid rgba(24,24,27,0.08);background:#FFFFFF;padding:48px;">
                  <p style="margin:0;font-size:34px;font-weight:700;color:#18181B;">${brandName}</p>
                  <p style="margin:12px 0 0;font-size:28px;color:#71717A;">Swipe to see all ${input.totalSlides} signs.</p>
                </div>`
          }
        </div>
        <div style="margin-top:36px;display:flex;justify-content:space-between;align-items:center;">
          ${logoHtml}
          ${
            isLast && ctaText
              ? `<span style="background:${accent};color:#fff;padding:20px 40px;border-radius:999px;font-size:30px;font-weight:800;">${ctaText}</span>`
              : `<span style="color:${accent};font-size:28px;font-weight:800;">Swipe →</span>`
          }
        </div>
      </div>`;
  } else if (input.visualMode === "tiktok_white_box") {
    const isIg = input.aspectRatio === "4:5";
    const safePadding = isIg
      ? "110px 90px 140px 90px"
      : "230px 130px 510px 130px";
    const justify =
      input.textPosition === "top"
        ? "flex-start"
        : input.textPosition === "bottom"
          ? "flex-end"
          : "center";
    const words = input.headline.trim().split(/\s+/).filter(Boolean);
    const stripLines: string[] = [];
    let buf = "";
    for (const word of words) {
      if (!buf) buf = word;
      else if ((buf + " " + word).length <= 22) buf += " " + word;
      else {
        stripLines.push(buf);
        buf = word;
      }
    }
    if (buf) stripLines.push(buf);
    const fontSize =
      stripLines.length <= 2 ? 68 : stripLines.length <= 4 ? 60 : 54;

    bodyMarkup = `
      <div class="slide" style="background:${dark};position:relative;">
        ${photoBg}
        <div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,0.16) 0%,rgba(0,0,0,0.04) 45%,rgba(0,0,0,0.22) 100%);"></div>
        <div style="position:relative;z-index:2;display:flex;flex-direction:column;justify-content:${justify};align-items:center;height:100%;padding:${safePadding};text-align:center;">
          <div style="display:flex;flex-direction:column;align-items:center;max-width:820px;">
            ${stripLines
              .map(
                (line, idx) =>
                  `<span style="display:inline-block;background:#FFFFFF;color:#111111;font-family:'TikTok Sans','Plus Jakarta Sans',sans-serif;font-size:${fontSize}px;font-weight:600;line-height:1.18;letter-spacing:-0.015em;padding:10px 28px;border-radius:18px;${idx > 0 ? "margin-top:-6px;" : ""}box-shadow:0 4px 18px rgba(0,0,0,0.16);">${escapeHtml(line)}</span>`,
              )
              .join("")}
          </div>
        </div>
      </div>`;
  } else if (input.visualMode === "iphone_notes") {
    const bulletItems = supporting
      ? supporting
          .split(/(?<=[.!?])\s+/)
          .filter(Boolean)
          .slice(0, 4)
      : [];
    bodyMarkup = `
      <div class="slide" style="background:#FAF8F3;color:#1C1C1E;display:flex;flex-direction:column;padding:52px 68px 110px;font-family:-apple-system,BlinkMacSystemFont,'SF Pro Display','Plus Jakarta Sans',sans-serif;">
        <!-- iOS Status Bar -->
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:26px;font-weight:700;color:#1C1C1E;">
          <span>9:41</span>
          <div style="display:flex;align-items:center;gap:14px;font-size:22px;">
            <span>•••</span>
            <span>5G</span>
            <span style="display:inline-block;width:42px;height:20px;border:2.5px solid #1C1C1E;border-radius:6px;padding:2px;"><span style="display:block;width:82%;height:100%;background:#1C1C1E;border-radius:2px;"></span></span>
          </div>
        </div>

        <!-- Authentic Apple Notes Nav Bar -->
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:36px;color:#E5A100;font-size:32px;font-weight:500;">
          <span style="display:flex;align-items:center;gap:8px;"><span style="font-size:44px;line-height:0.8;">‹</span> Notes</span>
          <div style="display:flex;align-items:center;gap:34px;font-size:30px;">
            <span>⋯</span>
            <span style="font-weight:600;">Done</span>
          </div>
        </div>

        <div style="margin-top:26px;text-align:center;font-size:23px;color:#8E8E93;font-weight:400;">
          Today at 9:41 AM
        </div>

        <!-- Direct Full-Screen Note Content -->
        <div style="margin-top:46px;flex:1;display:flex;flex-direction:column;">
          <h1 style="margin:0;font-size:64px;font-weight:700;line-height:1.15;letter-spacing:-0.025em;color:#1C1C1E;">${headline}</h1>
          <div style="margin-top:34px;height:1.5px;background:rgba(28,28,30,0.08);"></div>
          ${
            bulletItems.length
              ? `<div style="margin-top:38px;display:flex;flex-direction:column;gap:28px;">
                  ${bulletItems
                    .map(
                      (item, idx) => `
                    <div style="display:flex;align-items:flex-start;gap:22px;">
                      <span style="margin-top:8px;width:36px;height:36px;border-radius:999px;${idx === 0 ? "background:#E5A100;color:#FFFFFF;" : "border:2.5px solid #C7C7CC;color:transparent;"}display:inline-flex;align-items:center;justify-content:center;font-size:20px;font-weight:700;flex-shrink:0;">✓</span>
                      <span style="font-size:38px;line-height:1.38;color:#2C2C2E;font-weight:400;">${item}</span>
                    </div>`,
                    )
                    .join("")}
                </div>`
              : ""
          }
          ${
            input.photoDataUri
              ? `<div style="margin-top:auto;padding-top:42px;">
                  <div style="height:540px;border-radius:20px;overflow:hidden;border:1px solid rgba(28,28,30,0.08);">
                    <img src="${input.photoDataUri}" alt="" style="width:100%;height:100%;object-fit:cover;" />
                  </div>
                </div>`
              : ""
          }
        </div>

        <!-- Subtle iOS Notes Bottom Toolbar -->
        <div style="margin-top:36px;padding-top:24px;border-top:1.5px solid rgba(28,28,30,0.08);display:flex;justify-content:space-between;align-items:center;color:#E5A100;font-size:28px;font-weight:500;">
          <span>Checklist</span>
          <span style="font-size:22px;color:#8E8E93;">${isLast && ctaText ? ctaText : brandName}</span>
          <span>✎</span>
        </div>
      </div>`;
  } else if (input.visualMode === "split_before_after") {
    const isAfterSide = ["proof", "solution", "cta"].includes(input.role);
    const badgeColor = isAfterSide ? "#10B981" : "#EF4444";
    const badgeText = kicker || (isAfterSide ? "AFTER" : "BEFORE");
    bodyMarkup = `
      <div class="slide" style="background:${dark};color:#FFFFFF;display:flex;flex-direction:column;padding:108px 68px 156px;">
        ${progressBarHtml(input.slideNumber, input.totalSlides, badgeColor, "rgba(255,255,255,0.18)")}
        <div style="margin-top:42px;display:flex;justify-content:space-between;align-items:center;">
          <span style="background:${badgeColor};color:#fff;padding:12px 28px;border-radius:999px;font-size:24px;font-weight:800;letter-spacing:0.1em;">${badgeText}</span>
          <span style="font-size:24px;font-weight:700;color:rgba(255,255,255,0.6);">${padSlide}</span>
        </div>
        <h1 style="margin:36px 0 0;font-size:74px;font-weight:800;line-height:1.1;letter-spacing:-0.03em;color:#FFFFFF;">${headline}</h1>
        ${supporting ? `<p style="margin:24px 0 0;font-size:34px;line-height:1.4;color:rgba(255,255,255,0.78);">${supporting}</p>` : ""}
        <div style="margin-top:44px;flex:1;border-radius:36px;overflow:hidden;border:3px solid ${badgeColor};background:rgba(255,255,255,0.05);position:relative;display:flex;align-items:center;justify-content:center;">
          ${
            input.photoDataUri
              ? `<img src="${input.photoDataUri}" alt="" style="width:100%;height:100%;object-fit:cover;" />`
              : `<div style="padding:48px;text-align:center;">
                  <div style="font-size:120px;font-weight:900;color:${badgeColor};line-height:1;">${isAfterSide ? "✓" : "✕"}</div>
                  <p style="margin-top:20px;font-size:34px;font-weight:700;color:rgba(255,255,255,0.85);">${brandName}</p>
                </div>`
          }
        </div>
        <div style="margin-top:36px;display:flex;justify-content:space-between;align-items:center;">
          <span style="font-size:26px;font-weight:700;color:rgba(255,255,255,0.72);">${brandName}</span>
          ${
            isLast && ctaText
              ? `<span style="background:${accent};color:#fff;padding:22px 42px;border-radius:999px;font-size:32px;font-weight:800;">${ctaText}</span>`
              : `<span style="color:${badgeColor};font-size:28px;font-weight:800;letter-spacing:0.06em;">SWIPE →</span>`
          }
        </div>
      </div>`;
  } else if (input.visualMode === "polaroid_scrapbook") {
    const tilt = input.slideNumber % 2 === 0 ? "1.6deg" : "-1.6deg";
    bodyMarkup = `
      <div class="slide" style="background:#F3EDE2;background-image:radial-gradient(rgba(24,24,27,0.08) 1.5px,transparent 1.5px);background-size:28px 28px;color:#18181B;display:flex;flex-direction:column;padding:108px 72px 150px;">
        ${progressBarHtml(input.slideNumber, input.totalSlides, accent, "rgba(24,24,27,0.14)")}
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:30px;">
          <span style="font-size:24px;font-weight:700;color:#71717A;letter-spacing:0.1em;">${kicker || `MOMENT 0${input.slideNumber}`}</span>
          <span style="font-size:24px;font-weight:700;color:#71717A;">${padSlide}</span>
        </div>
        <div style="flex:1;display:flex;align-items:center;justify-content:center;padding:20px 0;">
          <div style="position:relative;width:100%;background:#FFFFFF;padding:38px 38px 72px;border-radius:10px;box-shadow:0 28px 65px rgba(24,24,27,0.16);transform:rotate(${tilt});">
            <div style="position:absolute;top:-22px;left:50%;transform:translateX(-50%) rotate(-2deg);width:220px;height:52px;background:rgba(245,222,179,0.75);border-radius:4px;box-shadow:0 2px 8px rgba(0,0,0,0.08);"></div>
            <div style="height:820px;background:#E8E2D7;overflow:hidden;border-radius:4px;display:flex;align-items:center;justify-content:center;">
              ${
                input.photoDataUri
                  ? `<img src="${input.photoDataUri}" alt="" style="width:100%;height:100%;object-fit:cover;" />`
                  : `<span style="font-family:'Instrument Serif',Georgia,serif;font-size:74px;color:#52525B;">${brandName}</span>`
              }
            </div>
            <div style="margin-top:40px;text-align:center;padding:0 12px;">
              <p style="margin:0;font-family:'Caveat','Plus Jakarta Sans',cursive;font-size:62px;font-weight:700;line-height:1.12;color:#18181B;">${headline}</p>
              ${supporting ? `<p style="margin:18px 0 0;font-size:28px;line-height:1.4;color:#52525B;font-weight:500;">${supporting}</p>` : ""}
            </div>
          </div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;">
          ${logoHtml}
          ${
            isLast && ctaText
              ? `<span style="background:${accent};color:#fff;padding:20px 40px;border-radius:999px;font-size:30px;font-weight:800;">${ctaText}</span>`
              : `<span style="font-size:28px;font-weight:800;color:${accent};">Swipe →</span>`
          }
        </div>
      </div>`;
  } else if (input.visualMode === "magazine_cover") {
    bodyMarkup = `
      <div class="slide" style="background:${dark};color:#FFFFFF;position:relative;">
        ${photoBg}
        <div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(14,13,18,0.72) 0%,rgba(14,13,18,0.16) 34%,rgba(14,13,18,0.22) 58%,rgba(14,13,18,0.88) 100%);"></div>
        <div style="position:relative;z-index:2;display:flex;flex-direction:column;height:100%;padding:102px 68px 150px;">
          ${progressBarHtml(input.slideNumber, input.totalSlides, "#FFFFFF", "rgba(255,255,255,0.28)")}
          <div style="margin-top:34px;border-top:2px solid rgba(255,255,255,0.45);border-bottom:2px solid rgba(255,255,255,0.45);padding:18px 0;text-align:center;">
            <div style="font-family:'Instrument Serif',Georgia,serif;font-size:96px;letter-spacing:0.12em;line-height:0.95;text-transform:uppercase;">${brandName}</div>
            <div style="margin-top:12px;display:flex;justify-content:space-between;font-size:20px;font-weight:600;letter-spacing:0.18em;color:rgba(255,255,255,0.82);">
              <span>${kicker || "EDITORIAL"}</span>
              <span>ISSUE ${padSlide}</span>
            </div>
          </div>
          <div style="margin-top:auto;">
            <h1 style="margin:0;font-family:'Instrument Serif',Georgia,serif;font-size:94px;font-weight:400;line-height:1.04;letter-spacing:-0.01em;color:#FFFFFF;">${headline}</h1>
            ${supporting ? `<p style="margin:26px 0 0;font-size:34px;line-height:1.42;color:rgba(255,255,255,0.86);font-weight:400;">${supporting}</p>` : ""}
            <div style="margin-top:42px;display:flex;justify-content:space-between;align-items:center;border-top:1px solid rgba(255,255,255,0.28);padding-top:28px;">
              <span style="font-size:24px;letter-spacing:0.12em;text-transform:uppercase;color:rgba(255,255,255,0.75);">${brandName}</span>
              ${
                isLast && ctaText
                  ? `<span style="background:${accent};color:#fff;padding:20px 40px;border-radius:999px;font-size:28px;font-weight:700;">${ctaText}</span>`
                  : `<span style="font-size:26px;font-weight:700;color:#fff;">Swipe to read →</span>`
              }
            </div>
          </div>
        </div>
      </div>`;
  } else if (input.visualMode === "bold_stat_card") {
    const heroTag = kicker || `0${input.slideNumber}`;
    bodyMarkup = `
      <div class="slide" style="background:${dark};color:#FFFFFF;display:flex;flex-direction:column;padding:108px 72px 156px;position:relative;overflow:hidden;">
        <div style="position:absolute;top:-160px;right:-160px;width:620px;height:620px;border-radius:999px;background:${accent};opacity:0.22;filter:blur(90px);"></div>
        <div style="position:relative;z-index:2;display:flex;flex-direction:column;height:100%;">
          ${progressBarHtml(input.slideNumber, input.totalSlides, accent, "rgba(255,255,255,0.16)")}
          <div style="margin-top:64px;display:inline-flex;align-self:flex-start;align-items:center;gap:16px;background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.14);padding:16px 32px;border-radius:20px;">
            <span style="width:16px;height:16px;border-radius:999px;background:${accent};"></span>
            <span style="font-size:28px;font-weight:800;letter-spacing:0.12em;color:#FFFFFF;">${heroTag}</span>
          </div>
          <div style="margin-top:42px;font-size:132px;font-weight:900;line-height:0.95;letter-spacing:-0.05em;color:${accent};">
            0${input.slideNumber}
          </div>
          <h1 style="margin:28px 0 0;font-size:74px;font-weight:800;line-height:1.12;letter-spacing:-0.03em;color:#FFFFFF;">${headline}</h1>
          ${supporting ? `<p style="margin:28px 0 0;font-size:34px;line-height:1.44;color:rgba(255,255,255,0.76);">${supporting}</p>` : ""}
          ${
            input.photoDataUri
              ? `<div style="margin-top:auto;padding-top:40px;">
                  <div style="height:520px;border-radius:30px;overflow:hidden;border:1px solid rgba(255,255,255,0.16);">
                    <img src="${input.photoDataUri}" alt="" style="width:100%;height:100%;object-fit:cover;" />
                  </div>
                </div>`
              : `<div style="margin-top:auto;"></div>`
          }
          <div style="margin-top:42px;display:flex;justify-content:space-between;align-items:center;">
            <span style="font-size:26px;font-weight:600;color:rgba(255,255,255,0.65);">${brandName} · ${padSlide}</span>
            ${
              isLast && ctaText
                ? `<span style="background:${accent};color:#fff;padding:22px 44px;border-radius:999px;font-size:32px;font-weight:800;">${ctaText}</span>`
                : `<span style="color:${accent};font-size:28px;font-weight:800;letter-spacing:0.08em;">NEXT →</span>`
            }
          </div>
        </div>
      </div>`;
  } else if (input.visualMode === "native_tiktok") {
    const isIg = input.aspectRatio === "4:5";
    const safePadding = isIg
      ? "110px 90px 140px 90px"
      : "230px 130px 510px 130px";
    const justify =
      input.textPosition === "top"
        ? "flex-start"
        : input.textPosition === "bottom"
          ? "flex-end"
          : "center";
    const words = input.headline.trim().split(/\s+/).filter(Boolean);
    const classicLines: string[] = [];
    let buf = "";
    for (const word of words) {
      if (!buf) buf = word;
      else if ((buf + " " + word).length <= 22) buf += " " + word;
      else {
        classicLines.push(buf);
        buf = word;
      }
    }
    if (buf) classicLines.push(buf);
    const fontSize =
      classicLines.length <= 2 ? 72 : classicLines.length <= 4 ? 64 : 56;

    bodyMarkup = `
      <div class="slide" style="background:${dark};position:relative;">
        ${photoBg}
        <div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,0.18) 0%,rgba(0,0,0,0.05) 45%,rgba(0,0,0,0.28) 100%);"></div>
        <div style="position:relative;z-index:2;display:flex;flex-direction:column;justify-content:${justify};align-items:center;height:100%;padding:${safePadding};text-align:center;">
          <div style="max-width:820px;font-family:'TikTok Sans','Plus Jakarta Sans',sans-serif;font-size:${fontSize}px;font-weight:700;line-height:1.18;letter-spacing:-0.015em;color:#FFFFFF;-webkit-text-stroke:12px #111111;paint-order:stroke fill;text-shadow:0 6px 24px rgba(0,0,0,0.42);">
            ${classicLines.map((line) => `<div>${escapeHtml(line)}</div>`).join("")}
          </div>
        </div>
      </div>`;
  } else if (input.visualMode === "bold_contrast") {
    bodyMarkup = `
      <div class="slide" style="background:${dark};color:#FFFFFF;display:flex;flex-direction:column;padding:108px 72px 156px;position:relative;overflow:hidden;">
        <div style="position:absolute;top:-120px;right:-120px;width:540px;height:540px;border-radius:999px;background:${accent};opacity:0.22;filter:blur(80px);"></div>
        <div style="position:relative;z-index:2;display:flex;flex-direction:column;height:100%;">
          ${progressBarHtml(input.slideNumber, input.totalSlides, accent, "rgba(255,255,255,0.16)")}
          ${kicker ? `<span style="margin-top:46px;align-self:flex-start;background:${accent};color:#fff;padding:12px 28px;border-radius:999px;font-size:24px;font-weight:800;letter-spacing:0.1em;">${kicker}</span>` : ""}
          <h1 style="margin:36px 0 0;font-size:${input.photoDataUri ? 74 : 86}px;font-weight:800;line-height:1.12;letter-spacing:-0.03em;">${headline}</h1>
          ${supporting ? `<p style="margin:24px 0 0;font-size:34px;line-height:1.42;color:rgba(255,255,255,0.75);">${supporting}</p>` : ""}
          ${
            input.photoDataUri
              ? `<div style="margin-top:auto;padding-top:42px;">
                  <div style="height:680px;border-radius:36px;overflow:hidden;">
                    <img src="${input.photoDataUri}" alt="" style="width:100%;height:100%;object-fit:cover;" />
                  </div>
                </div>`
              : `<div style="margin-top:auto;"></div>`
          }
          <div style="margin-top:40px;display:flex;justify-content:space-between;align-items:center;">
            <span style="font-size:26px;font-weight:600;color:rgba(255,255,255,0.62);">${brandName} · ${padSlide}</span>
            ${
              isLast && ctaText
                ? `<span style="background:${accent};color:#fff;padding:22px 44px;border-radius:999px;font-size:32px;font-weight:800;">${ctaText}</span>`
                : `<span style="color:${accent};font-size:26px;font-weight:800;letter-spacing:0.08em;">SWIPE →</span>`
            }
          </div>
        </div>
      </div>`;
  } else if (input.visualMode === "product_showcase") {
    bodyMarkup = `
      <div class="slide" style="background:${light};color:${dark};display:flex;flex-direction:column;padding:108px 72px 150px;">
        ${progressBarHtml(input.slideNumber, input.totalSlides, primary, "rgba(24,24,27,0.14)")}
        ${kicker ? `<span style="margin-top:38px;align-self:flex-start;background:${accent};color:#fff;padding:10px 26px;border-radius:999px;font-size:22px;font-weight:800;letter-spacing:0.1em;">${kicker}</span>` : ""}
        <h1 style="margin:28px 0 0;font-size:66px;font-weight:800;line-height:1.14;letter-spacing:-0.03em;color:${dark};">${headline}</h1>
        <div style="margin-top:40px;flex:1;background:#FFFFFF;border:3px solid rgba(24,24,27,0.09);border-radius:44px;padding:22px;box-shadow:0 24px 60px rgba(24,24,27,0.08);display:flex;align-items:center;justify-content:center;overflow:hidden;">
          ${
            input.photoDataUri
              ? `<img src="${input.photoDataUri}" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:28px;" />`
              : `<span style="font-size:54px;font-weight:800;color:${primary};">${brandName}</span>`
          }
        </div>
        ${supporting ? `<p style="margin:28px 0 0;text-align:center;font-size:30px;line-height:1.4;color:#52525B;">${supporting}</p>` : ""}
        <div style="margin-top:36px;display:flex;justify-content:space-between;align-items:center;">
          ${logoHtml}
          ${
            isLast && ctaText
              ? `<span style="background:${primary};color:#fff;padding:20px 40px;border-radius:999px;font-size:30px;font-weight:800;">${ctaText}</span>`
              : `<span style="color:${accent};font-size:28px;font-weight:800;">${padSlide} →</span>`
          }
        </div>
      </div>`;
  } else {
    // branded_editorial
    bodyMarkup = `
      <div class="slide" style="background:${light};color:${dark};display:flex;flex-direction:column;padding:108px 72px 150px;">
        ${progressBarHtml(input.slideNumber, input.totalSlides, accent, "rgba(24,24,27,0.14)")}
        <div style="margin-top:34px;display:flex;justify-content:space-between;align-items:center;">
          <span style="font-size:24px;font-weight:800;letter-spacing:0.12em;color:${accent};">${kicker || `SLIDE 0${input.slideNumber}`}</span>
          <span style="font-size:24px;font-weight:700;color:rgba(24,24,27,0.5);">${padSlide}</span>
        </div>
        ${
          input.photoDataUri
            ? `<div style="margin-top:32px;height:780px;border-radius:32px;overflow:hidden;">
                <img src="${input.photoDataUri}" alt="" style="width:100%;height:100%;object-fit:cover;" />
              </div>`
            : ""
        }
        <h1 style="margin:${input.photoDataUri ? "48px" : "auto"} 0 0;font-size:${input.photoDataUri ? 68 : 84}px;font-weight:800;line-height:1.14;letter-spacing:-0.03em;color:${dark};">${headline}</h1>
        ${supporting ? `<p style="margin:24px 0 0;font-size:32px;line-height:1.42;color:#52525B;">${supporting}</p>` : ""}
        <div style="margin-top:auto;padding-top:36px;border-top:2px solid rgba(24,24,27,0.1);display:flex;justify-content:space-between;align-items:center;">
          ${logoHtml}
          ${
            isLast && ctaText
              ? `<span style="background:${accent};color:#fff;padding:20px 38px;border-radius:999px;font-size:28px;font-weight:800;">${ctaText}</span>`
              : `<span style="color:${accent};font-size:28px;font-weight:800;">Swipe →</span>`
          }
        </div>
      </div>`;
  }

  const canvasHeight = input.aspectRatio === "4:5" ? 1350 : 1920;
  const fontUrl = input.tiktokFontUrl?.trim() || "/fonts/TikTokSans.ttf";

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1080, height=${canvasHeight}" />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=Caveat:wght@700&family=Instrument+Serif:ital@0;1&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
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
        height: ${canvasHeight}px;
        overflow: hidden;
        font-family: "TikTok Sans", "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif;
        -webkit-font-smoothing: antialiased;
      }
      .slide {
        width: 1080px;
        height: ${canvasHeight}px;
        overflow: hidden;
      }
    </style>
  </head>
  <body>
    ${bodyMarkup}
  </body>
</html>`;
}
