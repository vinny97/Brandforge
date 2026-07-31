import sharp from "sharp";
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
  const svg = `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="${input.brand.backgroundColour}"/>${headline}${content}${cta}</svg>`;
  return {
    bytes: await sharp(Buffer.from(svg)).png().toBuffer(),
    width,
    height,
    mimeType: "image/png" as const,
    visual,
  };
}
