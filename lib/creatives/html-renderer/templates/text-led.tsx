import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import type { HtmlSocialRenderInput } from "../types";

function documentFor(input: HtmlSocialRenderInput, content: React.ReactNode) {
  const markup = renderToStaticMarkup(
    <main
      className={`social-post ${input.templateId}`}
      style={
        {
          "--primary": input.brand.primaryColor ?? "#31383F",
          "--accent": input.brand.accentColor ?? "#D7A55A",
          "--surface": input.brand.backgroundColor ?? "#F3EFE7",
          "--ink": input.brand.textColor ?? "#202428",
          "--headline-font":
            input.brand.headingFontFamily ??
            'Georgia, "Times New Roman", serif',
          "--body-font":
            input.brand.bodyFontFamily ?? "Arial, Helvetica, sans-serif",
        } as React.CSSProperties
      }
    >
      {content}
    </main>,
  );
  return `<!doctype html><html><head><meta charset="utf-8" /><style>
${input.brand.fontFacesCss ?? ""}
* { box-sizing: border-box; }
html, body { width: ${input.width}px; height: ${input.height}px; margin: 0; overflow: hidden; }
body { font-family: var(--body-font); }
.social-post { position: relative; width: 100%; height: 100%; overflow: hidden; color: var(--ink); background: var(--surface); font-family: var(--body-font); }
.hero-fallback { position: absolute; inset: 0; pointer-events: none; }
.brand { position: relative; z-index: 2; font-size: 17px; font-weight: 750; letter-spacing: .11em; text-transform: uppercase; }
.eyebrow { margin: 0; color: var(--primary); font-size: 19px; font-weight: 760; letter-spacing: .12em; line-height: 1.2; text-transform: uppercase; }
h1 { position: relative; z-index: 2; margin: 0; max-width: 900px; font-family: var(--headline-font); font-size: 92px; font-weight: 720; letter-spacing: -.055em; line-height: .98; text-wrap: balance; overflow-wrap: anywhere; }
.body { position: relative; z-index: 2; margin: 0; max-width: 790px; font-size: 29px; line-height: 1.38; letter-spacing: -.022em; overflow-wrap: anywhere; }
.typography-editorial-01 { display: grid; grid-template-rows: auto 1fr auto; padding: 70px 74px 68px; }
.typography-editorial-01::before { content: ""; position: absolute; width: 520px; height: 520px; right: 24px; top: 24px; border-radius: 50%; border: 100px solid color-mix(in srgb, var(--accent) 28%, transparent); }
.typography-editorial-01::after { content: ""; position: absolute; width: 210px; height: 18px; left: 74px; bottom: 67px; border-radius: 99px; background: var(--accent); }
.typography-editorial-01 .brand { align-self: start; }
.typography-editorial-01 .copy { align-self: center; display: grid; gap: 31px; padding-bottom: 35px; }
.typography-editorial-01 .body { color: color-mix(in srgb, var(--ink) 78%, var(--surface)); }
.typography-editorial-01 .footer { position: relative; z-index: 2; justify-self: end; color: color-mix(in srgb, var(--ink) 62%, var(--surface)); font-size: 18px; }
.process-notes-01 { display: grid; grid-template-rows: auto auto 1fr; gap: 46px; padding: 68px 72px 72px; background: color-mix(in srgb, var(--surface) 94%, white); }
.process-notes-01::before { content: ""; position: absolute; inset: 0 auto 0 0; width: 19px; background: var(--accent); }
.process-notes-01 .heading { display: grid; gap: 24px; }
.process-notes-01 h1 { max-width: 880px; font-size: 72px; }
.process-notes-01 .notes { position: relative; z-index: 2; display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 20px; align-self: stretch; min-height: 0; }
.process-notes-01 .note { display: grid; grid-template-rows: auto 1fr; align-content: start; gap: 28px; min-width: 0; padding: 34px 30px; border: 2px solid color-mix(in srgb, var(--ink) 12%, transparent); border-radius: 26px; background: color-mix(in srgb, white 58%, var(--surface)); box-shadow: 0 18px 45px color-mix(in srgb, var(--ink) 8%, transparent); }
.process-notes-01 .number { display: grid; place-items: center; width: 52px; height: 52px; border-radius: 50%; color: var(--surface); background: var(--primary); font-size: 21px; font-weight: 800; }
.process-notes-01 .note p { margin: 0; font-size: 24px; font-weight: 620; line-height: 1.35; overflow-wrap: anywhere; }
</style></head><body>${markup}</body></html>`;
}

function Brand({ input }: { input: HtmlSocialRenderInput }) {
  return (
    <div className="brand" data-testid="brand">
      {input.brand.name}
    </div>
  );
}

export function typographyEditorialHtml(input: HtmlSocialRenderInput) {
  return documentFor(
    input,
    <>
      <div className="hero-fallback" data-testid="hero-fallback" />
      <Brand input={input} />
      <section className="copy">
        {input.content.eyebrow ? (
          <p className="eyebrow">{input.content.eyebrow}</p>
        ) : null}
        <h1 data-testid="headline">{input.content.headline}</h1>
        {input.content.body ? (
          <p className="body">{input.content.body}</p>
        ) : null}
      </section>
      <div className="footer">A useful note from {input.brand.name}</div>
    </>,
  );
}

export function processNotesHtml(input: HtmlSocialRenderInput) {
  const points = (input.content.points ?? []).filter(Boolean).slice(0, 3);
  return documentFor(
    input,
    <>
      <div className="hero-fallback" data-testid="hero-fallback" />
      <Brand input={input} />
      <section className="heading">
        {input.content.eyebrow ? (
          <p className="eyebrow">{input.content.eyebrow}</p>
        ) : null}
        <h1 data-testid="headline">{input.content.headline}</h1>
      </section>
      <section className="notes">
        {points.map((point, index) => (
          <article className="note" key={`${index}-${point}`}>
            <span className="number">{index + 1}</span>
            <p className="body">{point}</p>
          </article>
        ))}
      </section>
    </>,
  );
}
