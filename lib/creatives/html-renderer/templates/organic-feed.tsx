import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import type { HtmlSocialRenderInput } from "../types";

type PostProps = {
  input: HtmlSocialRenderInput;
  children: React.ReactNode;
  className: string;
};

function documentFor({ input, children, className }: PostProps) {
  const markup = renderToStaticMarkup(
    <main
      className={`social-post ${className}`}
      style={
        {
          "--primary": input.brand.primaryColor ?? "#6F4E37",
          "--secondary": input.brand.secondaryColor ?? "#F4EDE4",
          "--surface": input.brand.backgroundColor ?? "#FFFDF9",
          "--ink": input.brand.textColor ?? "#2D211A",
          "--accent":
            input.brand.accentColor ?? input.brand.primaryColor ?? "#6F4E37",
          "--headline-font":
            input.brand.headingFontFamily ??
            'Georgia, "Times New Roman", serif',
          "--body-font":
            input.brand.bodyFontFamily ?? "Arial, Helvetica, sans-serif",
          "--hero-position": input.assets.heroPosition ?? "center",
        } as React.CSSProperties
      }
    >
      {children}
    </main>,
  );
  return `<!doctype html><html><head><meta charset="utf-8" /><style>
${input.brand.fontFacesCss ?? ""}
* { box-sizing: border-box; }
html, body { width: ${input.width}px; height: ${input.height}px; margin: 0; overflow: hidden; background: var(--surface); }
body { font-family: var(--body-font); }
.social-post { --brand-primary: var(--primary); --brand-secondary: var(--secondary); --text-primary: var(--ink); --text-secondary: color-mix(in srgb, var(--ink) 76%, var(--surface)); --radius-large: 28px; --radius-small: 12px; --space-xs: 12px; --space-sm: 22px; --space-md: 40px; --space-lg: 70px; width: 100%; height: 100%; overflow: hidden; color: var(--text-primary); background: var(--surface); font-family: var(--body-font); }
.hero-frame { min-width: 0; min-height: 0; overflow: hidden; background: linear-gradient(145deg, #d9d1c7, #f0e9de); }
.hero, .hero-fallback { display: block; width: 100%; height: 100%; object-fit: cover; object-position: var(--hero-position); }
.hero-fallback { background: linear-gradient(145deg, #d9d1c7, #f0e9de); }
.brand { font-family: var(--body-font); font-size: 16px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; }
.brand-logo { display: block; width: auto; max-width: 180px; height: 28px; object-fit: contain; }
.eyebrow { margin: 0; color: var(--brand-primary); font-size: 16px; font-weight: 700; letter-spacing: .1em; line-height: 1.2; text-transform: uppercase; }
h1 { margin: 0; font-family: var(--headline-font); font-weight: 700; letter-spacing: -.05em; line-height: 1.01; text-wrap: balance; overflow-wrap: anywhere; }
.body { margin: 0; font-size: 23px; line-height: 1.35; letter-spacing: -.02em; overflow-wrap: anywhere; }

/* Deliberately almost unbranded: the photograph is the entire post. */
.photo-only { position: relative; }
.photo-only .hero-frame { width: 100%; height: 100%; }
.photo-only .brand { position: absolute; right: 34px; bottom: 29px; padding: 9px 13px; border-radius: 999px; color: #fff; background: rgba(31, 20, 15, .42); font-size: 12px; letter-spacing: .1em; backdrop-filter: blur(8px); }

/* A compact caption rail that leaves the photograph as the dominant element. */
.minimal-branded { display: grid; grid-template-rows: minmax(0, 4.5fr) minmax(0, 1fr); }
.minimal-branded .caption { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 32px; padding: 30px 48px 34px; border-top: 10px solid var(--accent); }
.minimal-branded h1 { max-width: 770px; font-size: 43px; }
.minimal-branded .brand { white-space: nowrap; font-size: 13px; }

/* An occasional editorial post: clear structure, less empty space and one brand mark. */
.editorial-brand { display: grid; grid-template-rows: minmax(0, 1.35fr) minmax(0, 1fr); }
.editorial-brand .hero-frame { margin: 42px 42px 0; border-radius: 28px; box-shadow: 0 12px 36px color-mix(in srgb, var(--ink) 17%, transparent); }
.editorial-brand .copy { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-content: center; gap: 22px 34px; padding: 39px 70px 48px; }
.editorial-brand .copy-main { grid-column: 1 / -1; max-width: 860px; }
.editorial-brand h1 { font-size: 63px; }
.editorial-brand .body { margin-top: 19px; max-width: 680px; color: color-mix(in srgb, var(--ink) 77%, var(--surface)); }
.editorial-brand .brand { justify-self: end; align-self: start; }

/* Factual, simple information only; no invented reasons, reviews or claims. */
.simple-educational { display: grid; grid-template-rows: minmax(0, 1.12fr) minmax(0, .88fr); }
.simple-educational .hero-frame { margin: 35px 35px 0; border-radius: 26px; }
.simple-educational .note { display: grid; align-content: center; gap: 17px; padding: 45px 76px 52px; border-top: 14px solid var(--accent); }
.simple-educational h1 { max-width: 800px; font-size: 55px; }
.simple-educational .body { max-width: 745px; font-size: 27px; }
.simple-educational .brand { margin-top: 8px; font-size: 13px; }

/* Food-forward, like a small menu magazine; supportive copy stays short. */
.food-spotlight { display: grid; grid-template-rows: minmax(0, 3.15fr) minmax(0, 1fr); }
.food-spotlight .hero-frame { position: relative; }
.food-spotlight .hero-frame::after { content: ""; position: absolute; inset: auto 0 0; height: 30%; background: linear-gradient(0deg, rgba(0,0,0,.35), transparent); pointer-events: none; }
.food-spotlight .copy { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-content: center; gap: 13px 28px; padding: 34px 60px 40px; }
.food-spotlight .copy-main { grid-column: 1 / -1; }
.food-spotlight h1 { font-size: 49px; }
.food-spotlight .body { margin-top: 9px; font-size: 22px; color: color-mix(in srgb, var(--ink) 77%, var(--surface)); }
.food-spotlight .brand { justify-self: end; font-size: 13px; }

/* Conversational community prompt: a genuine question, not a campaign CTA. */
.conversation-moment { display: grid; grid-template-rows: minmax(0, 2.35fr) minmax(0, 1fr); }
.conversation-moment .hero-frame { margin: 35px 35px 0; border-radius: 26px 26px 0 0; }
.conversation-moment .prompt { display: grid; align-content: center; gap: 21px; padding: 40px 70px 46px; background: var(--secondary); border-top: 14px solid var(--accent); }
.conversation-moment h1 { max-width: 830px; font-size: 61px; }
.conversation-moment .brand { font-size: 13px; }
</style></head><body>${markup}</body></html>`;
}

function Hero({ input }: { input: HtmlSocialRenderInput }) {
  return (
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
  );
}

function Brand({
  input,
  subtle = false,
}: {
  input: HtmlSocialRenderInput;
  subtle?: boolean;
}) {
  if (input.brand.showMark === false) return null;
  return (
    <div
      className="brand"
      data-testid="brand"
      data-subtle={subtle || undefined}
    >
      {input.brand.logoUrl ? (
        <img className="brand-logo" src={input.brand.logoUrl} alt="" />
      ) : (
        input.brand.name
      )}
    </div>
  );
}

export function photoOnlyHtml(input: HtmlSocialRenderInput) {
  return documentFor({
    input,
    className: "photo-only",
    children: (
      <>
        <Hero input={input} />
        <Brand input={input} subtle />
      </>
    ),
  });
}

export function minimalBrandedPhotoHtml(input: HtmlSocialRenderInput) {
  return documentFor({
    input,
    className: "minimal-branded",
    children: (
      <>
        <Hero input={input} />
        <section className="caption">
          <h1 data-testid="headline">{input.content.headline}</h1>
          <Brand input={input} />
        </section>
      </>
    ),
  });
}

export function editorialBrandHtml(input: HtmlSocialRenderInput) {
  return documentFor({
    input,
    className: "editorial-brand",
    children: (
      <>
        <Hero input={input} />
        <section className="copy">
          <Brand input={input} />
          <div className="copy-main">
            {input.content.eyebrow ? (
              <p className="eyebrow">{input.content.eyebrow}</p>
            ) : null}
            <h1 data-testid="headline">{input.content.headline}</h1>
            {input.content.body ? (
              <p className="body">{input.content.body}</p>
            ) : null}
          </div>
        </section>
      </>
    ),
  });
}

export function simpleEducationalHtml(input: HtmlSocialRenderInput) {
  return documentFor({
    input,
    className: "simple-educational",
    children: (
      <>
        <Hero input={input} />
        <section className="note">
          {input.content.eyebrow ? (
            <p className="eyebrow">{input.content.eyebrow}</p>
          ) : null}
          <h1 data-testid="headline">{input.content.headline}</h1>
          {input.content.body ? (
            <p className="body">{input.content.body}</p>
          ) : null}
          <Brand input={input} />
        </section>
      </>
    ),
  });
}

export function foodSpotlightHtml(input: HtmlSocialRenderInput) {
  return documentFor({
    input,
    className: "food-spotlight",
    children: (
      <>
        <Hero input={input} />
        <section className="copy">
          <Brand input={input} />
          <div className="copy-main">
            {input.content.eyebrow ? (
              <p className="eyebrow">{input.content.eyebrow}</p>
            ) : null}
            <h1 data-testid="headline">{input.content.headline}</h1>
            {input.content.body ? (
              <p className="body">{input.content.body}</p>
            ) : null}
          </div>
        </section>
      </>
    ),
  });
}

export function conversationMomentHtml(input: HtmlSocialRenderInput) {
  return documentFor({
    input,
    className: "conversation-moment",
    children: (
      <>
        <Hero input={input} />
        <section className="prompt">
          <h1 data-testid="headline">{input.content.headline}</h1>
          <Brand input={input} />
        </section>
      </>
    ),
  });
}
