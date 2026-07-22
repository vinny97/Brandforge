import "server-only";
import sharp, { type OverlayOptions } from "sharp";
import type { StaticCreativeRenderer } from "@/lib/domain/services";
import {
  outputDimensions,
  templateKeys,
  type TemplateKey,
} from "@/lib/domain/types";
import { CreativeRenderingError } from "@/lib/domain/errors";

export const templateRegistry: Record<
  TemplateKey,
  { label: string; description: string }
> = {
  "bold-headline": {
    label: "Bold headline",
    description: "Large statement, strong colour block and visible action.",
  },
  "product-spotlight": {
    label: "Product spotlight",
    description: "Visual-first layout with a concise benefit and action.",
  },
  "educational-tip": {
    label: "Educational tip",
    description: "Structured hierarchy with a branded learning footer.",
  },
};

export function assertTemplateKey(value: string): asserts value is TemplateKey {
  if (!templateKeys.includes(value as TemplateKey))
    throw new CreativeRenderingError();
}

function escapeXml(value: string) {
  return value.replace(
    /[<>&'\"]/g,
    (character) =>
      ({
        "<": "&lt;",
        ">": "&gt;",
        "&": "&amp;",
        "'": "&apos;",
        '"': "&quot;",
      })[character]!,
  );
}

export function wrapText(
  text: string,
  maxCharacters: number,
  maxLines: number,
) {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (candidate.length <= maxCharacters) line = candidate;
    else {
      if (line) lines.push(line);
      line = word;
    }
    if (lines.length === maxLines - 1) break;
  }
  if (line && lines.length < maxLines) lines.push(line);
  if (words.join(" ").length > lines.join(" ").length)
    lines[lines.length - 1] =
      `${lines[lines.length - 1].replace(/[.…]+$/, "")}…`;
  return lines;
}

function textBlock(
  lines: string[],
  x: number,
  y: number,
  size: number,
  lineHeight: number,
  colour: string,
  weight = 700,
  anchor: "start" | "middle" = "start",
) {
  return `<text x="${x}" y="${y}" fill="${colour}" font-family="Arial, Helvetica, sans-serif" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}">${lines.map((line, index) => `<tspan x="${x}" dy="${index ? lineHeight : 0}">${escapeXml(line)}</tspan>`).join("")}</text>`;
}

export class TemplateStaticCreativeRenderer implements StaticCreativeRenderer {
  async render(input: Parameters<StaticCreativeRenderer["render"]>[0]) {
    try {
      const { width, height } = outputDimensions[input.outputFormat];
      const template = (input.options?.templateKey ??
        input.brief.templateFamily) as string;
      assertTemplateKey(template);
      const isStory = height > 1500;
      const imageWidth =
        template === "educational-tip" ? Math.round(width * 0.36) : width;
      const imageHeight =
        template === "educational-tip"
          ? Math.round(height * (isStory ? 0.28 : 0.34))
          : Math.round(height * (isStory ? 0.55 : 0.52));
      const imageTop =
        template === "educational-tip"
          ? 82
          : template === "bold-headline"
            ? height - imageHeight
            : 0;
      const imageLeft =
        template === "educational-tip" ? width - imageWidth - 72 : 0;
      const background = input.brand.light_background_colour || "#FFFDF9";
      const foreground = input.brand.dark_background_colour || "#211A17";
      const accent = input.brand.accent_colour;
      const alignCenter = input.options?.textAlignment === "center";
      const x = alignCenter ? width / 2 : 82;
      const anchor = alignCenter ? "middle" : "start";
      const headlineSize = isStory
        ? 88
        : template === "bold-headline"
          ? 74
          : 66;
      const headlineLines = wrapText(
        input.brief.headline,
        template === "educational-tip" ? 16 : isStory ? 18 : 22,
        isStory ? 5 : 4,
      );
      const contentTop =
        template === "bold-headline"
          ? 120
          : template === "educational-tip"
            ? 110
            : imageHeight + 86;
      const suggestedCtaY =
        contentTop +
        88 +
        headlineLines.length * Math.round(headlineSize * 1.05) +
        145;
      const ctaY =
        template === "bold-headline"
          ? Math.min(imageTop - 98, suggestedCtaY)
          : height - 120;
      const svg = `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg"><rect x="0" y="${template === "bold-headline" ? 0 : height - 26}" width="${width}" height="${template === "bold-headline" ? 18 : 26}" fill="${accent}"/>${textBlock([input.brand.name.toUpperCase()], x, contentTop, 24, 28, accent, 700, anchor)}${textBlock(headlineLines, x, contentTop + 88, headlineSize, Math.round(headlineSize * 1.05), foreground, 800, anchor)}${input.brief.supportingCopy ? textBlock(wrapText(input.brief.supportingCopy, 48, 2), x, contentTop + 88 + headlineLines.length * Math.round(headlineSize * 1.05) + 36, 31, 42, foreground, 400, anchor) : ""}<rect x="${alignCenter ? width / 2 - 150 : 82}" y="${ctaY}" width="300" height="68" rx="34" fill="${input.brand.primary_colour}"/>${textBlock([input.brief.callToAction], alignCenter ? width / 2 : 232, ctaY + 44, 24, 28, "#FFFFFF", 700, "middle")}</svg>`;
      const backgroundLayer = await sharp(input.sourceImage)
        .resize(imageWidth, imageHeight, {
          fit: "cover",
          position: input.options?.focalPosition ?? "centre",
        })
        .png()
        .toBuffer();
      const composites: OverlayOptions[] = [
        { input: backgroundLayer, top: imageTop, left: imageLeft },
        { input: Buffer.from(svg), top: 0, left: 0 },
      ];
      if (input.logo && input.options?.logoVisible !== false) {
        const logo = await sharp(input.logo)
          .resize({
            width: 150,
            height: 90,
            fit: "inside",
            withoutEnlargement: true,
          })
          .png()
          .toBuffer();
        composites.push({ input: logo, top: 50, left: width - 200 });
      }
      const bytes = await sharp({
        create: { width, height, channels: 4, background },
      })
        .composite(composites)
        .png()
        .toBuffer();
      return { bytes, mimeType: "image/png" as const, width, height };
    } catch (error) {
      console.error("Creative rendering failed", { error });
      throw new CreativeRenderingError();
    }
  }
}
