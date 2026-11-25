import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import type {
  CreativeContrastTreatment,
  CreativeTextPosition,
  HtmlSocialRenderInput,
} from "../types";

type OverlayDefaults = {
  className: string;
  position: CreativeTextPosition;
  contrast: CreativeContrastTreatment;
};

const DEFAULTS: Record<string, OverlayDefaults> = {
  "full-bleed-bottom-left-01": {
    className: "cinematic-bottom",
    position: "bottom-left",
    contrast: "dark-gradient",
  },
  "full-bleed-top-left-01": {
    className: "editorial-top",
    position: "top-left",
    contrast: "dark-gradient",
  },
  "full-bleed-centered-01": {
    className: "centered-moment",
    position: "center",
    contrast: "dark-scrim",
  },
  "floating-glass-panel-01": {
    className: "floating-panel",
    position: "bottom-right",
    contrast: "glass",
  },
};

function BrandMark({ input }: { input: HtmlSocialRenderInput }) {
  if (input.brand.showMark === false) return null;
  return (
    <div className="brand" data-testid="brand">
      {input.brand.logoUrl ? (
        <img className="brand-logo" src={input.brand.logoUrl} alt="" />
      ) : (
        input.brand.name
      )}
    </div>
  );
}

export function fullBleedOverlayHtml(input: HtmlSocialRenderInput) {
  const defaults = DEFAULTS[input.templateId];
  if (!defaults)
    throw new Error(`Unsupported overlay composition: ${input.templateId}`);
  const position = input.composition?.textPosition ?? defaults.position;
  const contrast = input.composition?.contrastTreatment ?? defaults.contrast;
  const textTone = input.composition?.textColor ?? "light";
  const headlineLength = input.content.headline?.length ?? 0;
  const size =
    headlineLength > 72 ? "long" : headlineLength > 40 ? "medium" : "short";
  const markup = renderToStaticMarkup(
    <main
      className={`social-post ${defaults.className} position-${position} contrast-${contrast} text-${textTone} headline-${size}`}
      style={
        {
          "--primary": input.brand.primaryColor ?? "#171717",
          "--accent":
            input.brand.accentColor ?? input.brand.secondaryColor ?? "#ffffff",
          "--headline-font":
            input.brand.headingFontFamily ?? "Arial, Helvetica, sans-serif",
          "--body-font":
            input.brand.bodyFontFamily ?? "Arial, Helvetica, sans-serif",
          "--hero-position": input.assets.heroPosition ?? "center",
        } as React.CSSProperties
      }
    >
      <section className="hero-frame" aria-label="Feature image">
        {input.assets.heroImage ? (
          <img
            className="hero"
            data-testid="hero"
            src={input.assets.heroImage}
            alt=""
          />
        ) : (
          <div className="hero-fallback" data-testid="hero-fallback" />
        )}
      </section>
      <div className="contrast-layer" aria-hidden="true" />
      <section className="copy-layer">
        {input.content.eyebrow ? (
          <p className="eyebrow">{input.content.eyebrow}</p>
        ) : null}
        {input.content.headline ? (
          <h1 data-testid="headline">{input.content.headline}</h1>
        ) : null}
        {input.content.body ? (
          <p className="body">{input.content.body}</p>
        ) : null}
        <BrandMark input={input} />
      </section>
    </main>,
  );

  return `<!doctype html><html><head><meta charset="utf-8" /><style>
${input.brand.fontFacesCss ?? ""}
* { box-sizing: border-box; }
html, body { width: ${input.width}px; height: ${input.height}px; margin: 0; overflow: hidden; }
body { font-family: var(--body-font); }
.social-post { position: relative; width: 100%; height: 100%; overflow: hidden; isolation: isolate; background: #ddd; color: #fff; }
.hero-frame, .contrast-layer { position: absolute; inset: 0; width: 100%; height: 100%; }
.hero-frame { z-index: -2; overflow: hidden; }
.hero, .hero-fallback { display: block; width: 100%; height: 100%; object-fit: cover; object-position: var(--hero-position); }
.hero-fallback { background: linear-gradient(145deg, var(--primary), var(--accent)); }
.contrast-layer { z-index: -1; pointer-events: none; }
.contrast-dark-gradient.position-bottom-left .contrast-layer, .contrast-dark-gradient.position-bottom-right .contrast-layer { background: linear-gradient(0deg, rgba(0,0,0,.78) 0%, rgba(0,0,0,.34) 44%, transparent 72%); }
.contrast-dark-gradient.position-top-left .contrast-layer, .contrast-dark-gradient.position-top-right .contrast-layer { background: linear-gradient(180deg, rgba(0,0,0,.75) 0%, rgba(0,0,0,.28) 45%, transparent 72%); }
.contrast-light-gradient.position-bottom-left .contrast-layer, .contrast-light-gradient.position-bottom-right .contrast-layer { background: linear-gradient(0deg, rgba(255,255,255,.88), rgba(255,255,255,.3) 48%, transparent 74%); }
.contrast-light-gradient.position-top-left .contrast-layer, .contrast-light-gradient.position-top-right .contrast-layer { background: linear-gradient(180deg, rgba(255,255,255,.88), rgba(255,255,255,.3) 48%, transparent 74%); }
.contrast-dark-scrim .contrast-layer { background: rgba(0,0,0,.34); }
.copy-layer { position: absolute; display: flex; flex-direction: column; gap: 17px; width: min(790px, calc(100% - 112px)); padding: 0; }
.position-bottom-left .copy-layer { left: 62px; bottom: 66px; align-items: flex-start; text-align: left; }
.position-bottom-right .copy-layer { right: 62px; bottom: 66px; align-items: flex-end; text-align: right; }
.position-top-left .copy-layer { left: 62px; top: 66px; align-items: flex-start; text-align: left; }
.position-top-right .copy-layer { right: 62px; top: 66px; align-items: flex-end; text-align: right; }
.position-center .copy-layer { left: 50%; top: 50%; transform: translate(-50%, -50%); align-items: center; text-align: center; }
.text-dark { color: #151515; }
.text-light { color: #fff; }
.eyebrow { margin: 0; padding: 9px 14px; border-radius: 999px; background: var(--accent); color: var(--primary); font-family: var(--body-font); font-size: 18px; font-weight: 800; letter-spacing: .09em; line-height: 1; text-transform: uppercase; }
h1 { margin: 0; max-width: 100%; font-family: var(--headline-font); font-size: 78px; font-weight: 760; letter-spacing: -.045em; line-height: .98; text-wrap: balance; overflow-wrap: anywhere; text-shadow: 0 3px 24px rgba(0,0,0,.28); }
.headline-medium h1 { font-size: 68px; }
.headline-long h1 { font-size: 56px; line-height: 1.04; }
.body { margin: 0; max-width: 670px; font-family: var(--body-font); font-size: 25px; font-weight: 550; line-height: 1.32; text-wrap: balance; text-shadow: 0 2px 18px rgba(0,0,0,.32); }
.brand { margin-top: 5px; font-family: var(--body-font); font-size: 15px; font-weight: 800; letter-spacing: .1em; text-transform: uppercase; }
.brand-logo { display: block; width: auto; max-width: 160px; height: 30px; object-fit: contain; }
.editorial-top .copy-layer { border-left: 9px solid var(--accent); padding-left: 25px; }
.centered-moment h1 { max-width: 850px; font-size: 88px; }
.floating-panel .copy-layer { width: min(710px, calc(100% - 112px)); padding: 38px 42px 40px; border: 1px solid rgba(255,255,255,.34); border-radius: 28px; background: rgba(20,20,20,.5); box-shadow: 0 22px 70px rgba(0,0,0,.2); backdrop-filter: blur(18px); }
.floating-panel.text-dark .copy-layer { background: rgba(255,255,255,.74); border-color: rgba(255,255,255,.72); }
.floating-panel h1 { font-size: 59px; }
.floating-panel.headline-long h1 { font-size: 49px; }
</style></head><body>${markup}</body></html>`;
}
