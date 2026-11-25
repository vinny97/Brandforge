import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import type { HtmlSocialRenderInput } from "../types";

const fallbackHero =
  "linear-gradient(145deg, #d9d1c7 0%, #f0e9de 52%, #bd8d63 100%)";

/**
 * An intentionally quiet, editorial organic-social layout. The image and all
 * typography are positioned by CSS grid rather than a fixed-coordinate image
 * renderer, so headline length and source aspect ratio are handled naturally.
 */
export function editorialPhotoHeadlineHtml(input: HtmlSocialRenderInput) {
  const primary = input.brand.primaryColor ?? "#E65C43";
  const secondary = input.brand.secondaryColor ?? "#8A5BBE";
  const background = input.brand.backgroundColor ?? "#F7F3ED";
  const text = input.brand.textColor ?? "#252126";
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
          "--secondary": secondary,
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
      <section className="copy-panel">
        <div className="brand-row" data-testid="brand">
          <span className="brand-rule" />
          {brandMark}
        </div>
        <div className="copy-body">
          {input.content.eyebrow ? (
            <p className="eyebrow">{input.content.eyebrow}</p>
          ) : null}
          <h1 data-testid="headline">{input.content.headline}</h1>
          {input.content.body ? (
            <p className="body">{input.content.body}</p>
          ) : null}
        </div>
        {input.content.label ? (
          <span className="label">{input.content.label}</span>
        ) : null}
      </section>
      <section className="image-panel" aria-label="Feature image">
        {hero ? (
          <img className="hero" data-testid="hero" src={hero} alt="" />
        ) : (
          <div className="hero-fallback" data-testid="hero-fallback" />
        )}
        <div className="image-wash" />
      </section>
    </main>
  );
  const markup = renderToStaticMarkup(content);
  return `<!doctype html><html><head><meta charset="utf-8" /><style>
${input.brand.fontFacesCss ?? ""}
* { box-sizing: border-box; }
html, body { margin: 0; width: ${input.width}px; height: ${input.height}px; overflow: hidden; background: var(--surface); }
body { font-family: var(--headline-font); }
.social-post { width: 100%; height: 100%; overflow: hidden; display: grid; grid-template-rows: minmax(0, .92fr) minmax(0, 1.08fr); color: var(--ink); background: var(--surface); }
.copy-panel { min-height: 0; position: relative; display: grid; grid-template-rows: auto 1fr auto; gap: 30px; padding: 68px 72px 58px; }
.copy-panel::after { content: ""; position: absolute; right: 72px; top: 74px; width: 76px; height: 10px; border-radius: 999px; background: linear-gradient(90deg, var(--primary), var(--secondary)); }
.brand-row { display: flex; align-items: center; gap: 15px; min-height: 30px; font-family: var(--body-font); font-size: 21px; font-weight: 700; letter-spacing: -.02em; }
.brand-rule { width: 30px; height: 4px; border-radius: 99px; background: var(--primary); }
.brand-logo { width: auto; max-width: 175px; height: 32px; object-fit: contain; object-position: left center; }
.brand-name { max-width: 520px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.copy-body { align-self: end; max-width: 875px; }
.eyebrow { margin: 0 0 20px; font-family: var(--body-font); color: color-mix(in srgb, var(--primary) 76%, var(--ink)); font-size: 21px; font-weight: 700; letter-spacing: .075em; line-height: 1.25; text-transform: uppercase; }
h1 { margin: 0; font-size: clamp(58px, 6.65vw, 82px); line-height: .99; letter-spacing: -.055em; font-weight: 700; text-wrap: balance; overflow-wrap: anywhere; }
.body { max-width: 705px; margin: 27px 0 0; font-family: var(--body-font); font-size: 25px; line-height: 1.32; letter-spacing: -.02em; color: color-mix(in srgb, var(--ink) 74%, var(--surface)); overflow-wrap: anywhere; }
.label { align-self: end; width: fit-content; max-width: 100%; font-family: var(--body-font); font-size: 17px; font-weight: 700; letter-spacing: .055em; line-height: 1.25; text-transform: uppercase; color: var(--ink); }
.image-panel { min-height: 0; position: relative; margin: 0 40px 40px; overflow: hidden; border-radius: 34px; background: ${fallbackHero}; box-shadow: 0 12px 40px rgba(37, 33, 38, .13); }
.hero, .hero-fallback { width: 100%; height: 100%; display: block; object-fit: cover; object-position: var(--hero-position); }
.image-wash { pointer-events: none; position: absolute; inset: auto 0 0; height: 34%; background: linear-gradient(0deg, rgba(0,0,0,.22), transparent); }
</style></head><body>${markup}</body></html>`;
}
