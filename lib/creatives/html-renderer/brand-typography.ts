import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";

const require = createRequire(import.meta.url);

const BUNDLED_FONTS = {
  "DM Sans":
    "@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2",
  Manrope: "@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2",
  "Playfair Display":
    "@fontsource-variable/playfair-display/files/playfair-display-latin-wght-normal.woff2",
  Fraunces:
    "@fontsource-variable/fraunces/files/fraunces-latin-wght-normal.woff2",
} as const;

type BundledFont = keyof typeof BUNDLED_FONTS;
type MatchMode = "exact" | "analogue" | "default";
const fontData = new Map<BundledFont, Promise<string>>();

function cleanDetectedFont(value?: string | null) {
  return (
    value
      ?.split(",")[0]
      ?.replace(/["']/g, "")
      .replace(/[^a-z0-9 -]/gi, "")
      .trim()
      .slice(0, 80) || null
  );
}

function exactBundledFont(value?: string | null): BundledFont | null {
  const normalized = cleanDetectedFont(value)?.toLowerCase();
  if (!normalized) return null;
  return (
    (Object.keys(BUNDLED_FONTS) as BundledFont[]).find(
      (font) => font.toLowerCase() === normalized,
    ) ?? null
  );
}

function resemblesSerif(value: string) {
  return /serif|times|georgia|garamond|baskerville|didot|bodoni|caslon|minion|merriweather|lora|cormorant|libre|spectral/i.test(
    value,
  );
}

function chooseHeading(input: {
  detected?: string | null;
  visualStyle?: string | null;
  industry?: string | null;
}): { font: BundledFont; mode: MatchMode } {
  const exact = exactBundledFont(input.detected);
  if (exact) return { font: exact, mode: "exact" };
  const context = [input.detected, input.visualStyle, input.industry]
    .filter(Boolean)
    .join(" ");
  if (/playful|friendly|bakery|dessert|food|cafe|creative/i.test(context))
    return { font: "Fraunces", mode: input.detected ? "analogue" : "default" };
  if (
    resemblesSerif(context) ||
    /luxury|premium|editorial|elegant|beauty|salon|restaurant|hotel/i.test(
      context,
    )
  )
    return {
      font: "Playfair Display",
      mode: input.detected ? "analogue" : "default",
    };
  if (/saas|software|technology|professional|modern|minimal/i.test(context))
    return { font: "Manrope", mode: input.detected ? "analogue" : "default" };
  return { font: "DM Sans", mode: input.detected ? "analogue" : "default" };
}

function chooseBody(input: {
  detected?: string | null;
  heading: BundledFont;
}): { font: BundledFont; mode: MatchMode } {
  const exact = exactBundledFont(input.detected);
  if (exact) return { font: exact, mode: "exact" };
  if (input.heading === "Manrope")
    return { font: "Manrope", mode: input.detected ? "analogue" : "default" };
  return { font: "DM Sans", mode: input.detected ? "analogue" : "default" };
}

async function dataUrlFor(font: BundledFont) {
  let pending = fontData.get(font);
  if (!pending) {
    pending = readFile(require.resolve(BUNDLED_FONTS[font])).then(
      (bytes) => `data:font/woff2;base64,${bytes.toString("base64")}`,
    );
    fontData.set(font, pending);
  }
  return pending;
}

export async function resolveBrandTypography(input: {
  headingFont?: string | null;
  bodyFont?: string | null;
  visualStyle?: string | null;
  industry?: string | null;
}) {
  const heading = chooseHeading({
    detected: input.headingFont,
    visualStyle: input.visualStyle,
    industry: input.industry,
  });
  const body = chooseBody({ detected: input.bodyFont, heading: heading.font });
  const [headingDataUrl, bodyDataUrl] = await Promise.all([
    dataUrlFor(heading.font),
    dataUrlFor(body.font),
  ]);
  return {
    headingFontFamily: '"BrandForge Heading", Georgia, serif',
    bodyFontFamily: '"BrandForge Body", Arial, sans-serif',
    fontFacesCss: [
      `@font-face { font-family: "BrandForge Heading"; src: url("${headingDataUrl}") format("woff2"); font-style: normal; font-weight: 100 900; font-display: block; }`,
      `@font-face { font-family: "BrandForge Body"; src: url("${bodyDataUrl}") format("woff2"); font-style: normal; font-weight: 100 900; font-display: block; }`,
    ].join("\n"),
    provenance: {
      requestedHeadingFont: cleanDetectedFont(input.headingFont),
      requestedBodyFont: cleanDetectedFont(input.bodyFont),
      resolvedHeadingFont: heading.font,
      resolvedBodyFont: body.font,
      headingMatchMode: heading.mode,
      bodyMatchMode: body.mode,
      source: "bundled-open-fonts" as const,
    },
  };
}
