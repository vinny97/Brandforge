import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import type { HtmlSocialRenderInput } from "../types";

/**
 * A content-first organic-social layout: the real photograph leads and the
 * post reads like a small moment from the feed, rather than a campaign ad.
 */
export function photoFirstContextHtml(input: HtmlSocialRenderInput) {
  const primary = input.brand.primaryColor ?? "#4A2C21";
  const background = input.brand.backgroundColor ?? "#FFFDF9";
  const text = input.brand.textColor ?? "#241C19";
  const hero = input.assets.heroImage;
  const brandMark = input.brand.logoUrl ? (
    <img className="brand-logo" src={input.brand.logoUrl} alt="" />
  ) : (
    <span className="brand-name">{input.brand.name}</span>
  );
  const content = (
    <main
      className="social-post"
      style={
        {
          "--primary": primary,
          "--surface": background,
          "--ink": text,
          "--headline-font":
            input.brand.headingFontFamily ??
            'Georgia, "Times New Roman", serif',
          "--body-font":
            input.brand.bodyFontFamily ?? "Arial, Helvetica, sans-serif",
          "--hero-position": input.assets.heroPosition ?? "center",
        } as React.CSSProperties
      }
    >
      <section className="image-panel" aria-label="Feature image">
        {hero ? (
          <img className="hero" data-testid="hero" src={hero} alt="" />
        ) : (
          <div className="hero-fallback" data-testid="hero-fallback" />
        )}
      </section>
      <section className="context-panel">
        <div className="brand-row" data-testid="brand">
          <span className="brand-rule" />
          {brandMark}
        </div>
        <div className="copy">
          {input.content.eyebrow ? (
            <p className="eyebrow">{input.content.eyebrow}</p>
          ) : null}
          <h1 data-testid="headline">{input.content.headline}</h1>
          {input.content.body ? (
            <p className="body">{input.content.body}</p>
          ) : null}
        </div>
      </section>
    </main>
  );
  const markup = renderToStaticMarkup(content);
  return `<!doctype html><html><head><meta charset="utf-8" /><style>
${input.brand.fontFacesCss ?? ""}
* { box-sizing: border-box; }
html, body { margin: 0; width: ${input.width}px; height: ${input.height}px; overflow: hidden; background: var(--surface); }
body { font-family: var(--body-font); }
.social-post { width: 100%; height: 100%; display: grid; grid-template-rows: minmax(0, 1.72fr) minmax(0, .78fr); overflow: hidden; color: var(--ink); background: var(--surface); }
.image-panel { min-height: 0; position: relative; overflow: hidden; background: linear-gradient(145deg, #d9d1c7, #f0e9de); }
.hero, .hero-fallback { display: block; width: 100%; height: 100%; object-fit: cover; object-position: var(--hero-position); }
.context-panel { min-height: 0; padding: 42px 68px 48px; display: grid; grid-template-columns: minmax(0, 1fr) auto; grid-template-rows: auto 1fr; gap: 36px 28px; }
.brand-row { display: flex; grid-column: 2; align-items: center; justify-self: end; gap: 12px; min-height: 26px; font-size: 18px; font-weight: 700; letter-spacing: -.02em; }
.brand-rule { width: 26px; height: 4px; border-radius: 99px; background: var(--primary); }
.brand-logo { width: auto; max-width: 160px; height: 28px; object-fit: contain; }
.brand-name { max-width: 240px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.copy { grid-column: 1 / -1; align-self: end; max-width: 900px; }
.eyebrow { margin: 0 0 15px; color: var(--primary); font-size: 17px; font-weight: 700; letter-spacing: .08em; line-height: 1.2; text-transform: uppercase; }
h1 { margin: 0; font-family: var(--headline-font); font-size: clamp(50px, 6vw, 74px); font-weight: 700; line-height: 1.01; letter-spacing: -.05em; text-wrap: balance; overflow-wrap: anywhere; }
.body { max-width: 690px; margin: 18px 0 0; color: color-mix(in srgb, var(--ink) 76%, var(--surface)); font-size: 24px; line-height: 1.32; letter-spacing: -.025em; overflow-wrap: anywhere; }
</style></head><body>${markup}</body></html>`;
}
