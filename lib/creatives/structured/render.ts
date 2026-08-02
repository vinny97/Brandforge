import sharp, { type OverlayOptions } from "sharp";
import { outputDimensions, type OutputFormat } from "@/lib/domain/types";
import { structuredVisualSchema } from "./schema";
import type { StructuredVisualBrand } from "./types";

const escapeXml = (value: string) =>
  value.replace(/[<>&'"]/g, (character) => {
    if (character === "<") return "&lt;";
    if (character === ">") return "&gt;";
    if (character === "&") return "&amp;";
    if (character === "'") return "&apos;";
    return "&quot;";
  });

function lines(
  values: string[],
  x: number,
  y: number,
  colour: string,
  size: number,
) {
  return values
    .map(
      (value, index) =>
        `<text x="${x}" y="${y + index * (size + 14)}" font-family="Arial" font-size="${size}" font-weight="600" fill="${colour}">• ${escapeXml(value)}</text>`,
    )
    .join("");
}

export async function renderStructuredVisual(input: {
  visual: unknown;
  brand: StructuredVisualBrand;
  format: OutputFormat;
  /**
   * A real or AI-generated supporting image. Structured copy remains the
   * subject of the post; the image gives the design depth without being used
   * as factual evidence.
   */
  backgroundImage?: Uint8Array;
}) {
  const visual = structuredVisualSchema.parse(input.visual);
  const { width, height } = outputDimensions[input.format];
  const headline = `<text x="72" y="112" font-family="Arial" font-size="54" font-weight="800" fill="${input.brand.foregroundColour}">${escapeXml(visual.headline)}</text>`;
  let content = "";
  if (visual.type === "comparison") {
    const gap = 28;
    const cardWidth = (width - 144 - gap) / 2;
    content = `<rect x="72" y="180" width="${cardWidth}" height="${height - 340}" rx="28" fill="${input.brand.primaryColour}"/><rect x="${72 + cardWidth + gap}" y="180" width="${cardWidth}" height="${height - 340}" rx="28" fill="${input.brand.accentColour}"/><text x="104" y="240" font-family="Arial" font-size="30" font-weight="800" fill="${input.brand.foregroundColour}">${escapeXml(visual.left.label)}</text>${lines(visual.left.points, 104, 294, input.brand.foregroundColour, 24)}<text x="${104 + cardWidth + gap}" y="240" font-family="Arial" font-size="30" font-weight="800" fill="${input.brand.backgroundColour}">${escapeXml(visual.right.label)}</text>${lines(visual.right.points, 104 + cardWidth + gap, 294, input.brand.backgroundColour, 24)}`;
  } else if (visual.type === "checklist") {
    content = visual.items
      .map(
        (item, index) =>
          `<rect x="72" y="${190 + index * 130}" width="64" height="64" rx="16" fill="${input.brand.accentColour}"/><text x="94" y="${235 + index * 130}" font-family="Arial" font-size="30" font-weight="800" fill="${input.brand.backgroundColour}">✓</text><text x="164" y="${232 + index * 130}" font-family="Arial" font-size="31" font-weight="600" fill="${input.brand.foregroundColour}">${escapeXml(item)}</text>`,
      )
      .join("");
  } else {
    content = visual.steps
      .map(
        (step, index) =>
          `<circle cx="108" cy="${224 + index * 180}" r="36" fill="${input.brand.accentColour}"/><text x="108" y="${235 + index * 180}" text-anchor="middle" font-family="Arial" font-size="25" font-weight="800" fill="${input.brand.backgroundColour}">${index + 1}</text><text x="170" y="${214 + index * 180}" font-family="Arial" font-size="31" font-weight="800" fill="${input.brand.foregroundColour}">${escapeXml(step.title)}</text><text x="170" y="${256 + index * 180}" font-family="Arial" font-size="23" fill="${input.brand.foregroundColour}">${escapeXml(step.body)}</text>`,
      )
      .join("");
  }
  const cta = visual.cta
    ? `<text x="72" y="${height - 58}" font-family="Arial" font-size="24" font-weight="700" fill="${input.brand.accentColour}">${escapeXml(visual.cta)}</text>`
    : "";
  const svg = `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="${input.brand.backgroundColour}" opacity="${input.backgroundImage ? "0.82" : "1"}"/>${headline}${content}${cta}</svg>`;
  const composites: OverlayOptions[] = [];
  if (input.backgroundImage) {
    const background = await sharp(input.backgroundImage)
      .rotate()
      .resize(width, height, { fit: "cover", position: "attention" })
      .modulate({ brightness: 0.58, saturation: 0.8 })
      .png()
      .toBuffer();
    composites.push({ input: background, top: 0, left: 0 });
  }
  composites.push({ input: Buffer.from(svg), top: 0, left: 0 });
  return {
    bytes: await sharp({
      create: {
        width,
        height,
        channels: 4,
        background: input.brand.backgroundColour,
      },
    })
      .composite(composites)
      .png()
      .toBuffer(),
    width,
    height,
    mimeType: "image/png" as const,
    visual,
    backgroundImageUsed: Boolean(input.backgroundImage),
  };
}
