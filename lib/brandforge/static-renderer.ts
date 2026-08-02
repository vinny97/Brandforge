import sharp, { type OverlayOptions } from "sharp";
import { outputFormats, type OutputFormat } from "./domain";
import { BrandForgeError } from "./errors";

export const templateFamilies = [
  "editorial_split",
  "pedestal_product",
  "benefit_checklist",
  "bold_frame",
  "quiet_luxury",
  "product_stage",
  "soft_gradient",
  "numbered_guide",
  "proof_quote",
  "kinetic_type",
  "photo_window",
  "minimal_offer",
  "layered_cards",
  "modernist_grid",
] as const;
export type TemplateFamily = (typeof templateFamilies)[number];

export type StaticRenderInput = {
  format: OutputFormat;
  template: TemplateFamily;
  colourMode?: "dark" | "light" | "accent";
  alignment?: "left" | "center" | "right";
  headline: string;
  body?: string;
  callToAction?: string;
  brand: {
    name: string;
    primaryColour: string;
    accentColour: string;
    backgroundColour: string;
    foregroundColour: string;
    headingFont?: string;
    bodyFont?: string;
  };
  background?: Uint8Array;
  logo?: Uint8Array;
  logoVisible?: boolean;
  focalPosition?: { x: number; y: number };
  output?: "png" | "jpeg";
  quality?: number;
};

export type StaticRenderResult = {
  bytes: Uint8Array;
  width: number;
  height: number;
  mimeType: "image/png" | "image/jpeg";
  textMetrics: {
    headlineFontSize: number;
    bodyFontSize: number;
    overflow: boolean;
  };
};

const xml = (value: string) =>
  value.replace(
    /[<>&'"]/g,
    (character) =>
      ({
        "<": "&lt;",
        ">": "&gt;",
        "&": "&amp;",
        "'": "&apos;",
        '"': "&quot;",
      })[character]!,
  );

export function wrapText(
  value: string,
  maxCharacters: number,
  maxLines: number,
) {
  const words = value.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    if (!current || `${current} ${word}`.length <= maxCharacters) {
      current = current ? `${current} ${word}` : word;
      continue;
    }
    lines.push(current);
    current = word;
    if (lines.length === maxLines) break;
  }
  if (lines.length < maxLines && current) lines.push(current);
  const consumed = lines.join(" ").split(/\s+/).length;
  const overflow = consumed < words.length;
  if (overflow && lines.length)
    lines[lines.length - 1] =
      `${lines[lines.length - 1].replace(/[.…]+$/, "")}…`;
  return { lines, overflow };
}

export function fitHeadline(value: string, width: number, height: number) {
  const available = width * 0.72;
  const maximum = Math.round(Math.min(width, height) * 0.092);
  for (let size = maximum; size >= 34; size -= 2) {
    const maxCharacters = Math.max(8, Math.floor(available / (size * 0.56)));
    const result = wrapText(value, maxCharacters, 4);
    if (!result.overflow && result.lines.length * size * 1.08 <= height * 0.36)
      return { ...result, size };
  }
  return {
    ...wrapText(value, Math.max(8, Math.floor(available / 20)), 4),
    size: 34,
    overflow: true,
  };
}

function templateDecoration(
  template: TemplateFamily,
  width: number,
  height: number,
  accent: string,
) {
  const common = `<circle cx="${width * 0.84}" cy="${height * 0.16}" r="${Math.min(width, height) * 0.15}" fill="${accent}" opacity=".22"/>`;
  switch (template) {
    case "editorial_split":
      return `${common}<rect x="${width * 0.58}" width="${width * 0.42}" height="${height}" fill="${accent}" opacity=".12"/>`;
    case "pedestal_product":
      return `<ellipse cx="${width * 0.5}" cy="${height * 0.75}" rx="${width * 0.32}" ry="${height * 0.08}" fill="${accent}" opacity=".24"/><path d="M${width * 0.18} ${height * 0.79}H${width * 0.82}" stroke="${accent}" stroke-width="3" opacity=".55"/>`;
    case "bold_frame":
      return `<rect x="48" y="48" width="${width - 96}" height="${height - 96}" rx="24" fill="none" stroke="${accent}" stroke-width="6"/>`;
    case "quiet_luxury":
      return `<line x1="${width * 0.12}" y1="${height * 0.18}" x2="${width * 0.88}" y2="${height * 0.18}" stroke="${accent}" stroke-width="2"/>`;
    case "product_stage":
      return `<ellipse cx="${width * 0.66}" cy="${height * 0.77}" rx="${width * 0.32}" ry="${height * 0.1}" fill="${accent}" opacity=".20"/>`;
    case "soft_gradient":
      return `${common}<circle cx="${width * 0.15}" cy="${height * 0.88}" r="${Math.min(width, height) * 0.22}" fill="${accent}" opacity=".12"/>`;
    case "numbered_guide":
      return `<text x="${width * 0.72}" y="${height * 0.5}" font-size="${Math.min(width, height) * 0.44}" font-weight="800" fill="${accent}" opacity=".10">01</text>`;
    case "proof_quote":
      return `<text x="${width * 0.08}" y="${height * 0.35}" font-size="${Math.min(width, height) * 0.32}" font-family="serif" fill="${accent}" opacity=".20">“</text>`;
    case "kinetic_type":
      return `<path d="M0 ${height * 0.66} L${width} ${height * 0.48} V${height * 0.7} L0 ${height * 0.88}Z" fill="${accent}" opacity=".13"/>`;
    case "photo_window":
      return `<rect x="${width * 0.58}" y="${height * 0.12}" width="${width * 0.3}" height="${height * 0.76}" rx="999" fill="${accent}" opacity=".16"/>`;
    case "minimal_offer":
      return `<rect x="${width * 0.1}" y="${height * 0.1}" width="${width * 0.12}" height="8" fill="${accent}"/>`;
    case "layered_cards":
      return `<rect x="${width * 0.58}" y="${height * 0.22}" width="${width * 0.28}" height="${height * 0.48}" rx="32" fill="${accent}" opacity=".10" transform="rotate(7 ${width * 0.72} ${height * 0.46})"/><rect x="${width * 0.61}" y="${height * 0.2}" width="${width * 0.28}" height="${height * 0.48}" rx="32" fill="${accent}" opacity=".14"/>`;
    case "modernist_grid":
      return `<path d="M${width * 0.5} 0V${height}M0 ${height * 0.5}H${width}" stroke="${accent}" opacity=".13" stroke-width="2"/>`;
  }
}

export class SharpStaticCreativeRenderer {
  async renderImagePost(input: StaticRenderInput) {
    return this.render(input);
  }
  async renderStory(input: StaticRenderInput) {
    return this.render(input);
  }
  async renderCarouselSlide(input: StaticRenderInput) {
    return this.render(input);
  }

  async render(input: StaticRenderInput): Promise<StaticRenderResult> {
    try {
      const { width, height } = outputFormats[input.format];
      const safe = Math.round(width * 0.075);
      const colours =
        input.colourMode === "light"
          ? {
              background: "#F7F4ED",
              foreground: "#171917",
              accent: input.brand.accentColour,
            }
          : input.colourMode === "accent"
            ? {
                background: input.brand.primaryColour,
                foreground: "#FFFFFF",
                accent: input.brand.accentColour,
              }
            : {
                background: input.brand.backgroundColour || "#171917",
                foreground: input.brand.foregroundColour || "#FFFFFF",
                accent: input.brand.accentColour,
              };
      const headline = fitHeadline(input.headline, width, height);
      const body = wrapText(
        input.body ?? "",
        Math.max(16, Math.floor((width * 0.64) / 27)),
        4,
      );
      const anchor =
        input.alignment === "center"
          ? "middle"
          : input.alignment === "right"
            ? "end"
            : "start";
      const x =
        input.alignment === "center"
          ? width / 2
          : input.alignment === "right"
            ? width - safe
            : safe;
      const headingY =
        height * 0.43 - (headline.lines.length - 1) * headline.size * 0.56;
      const headlineSvg = headline.lines
        .map(
          (line, index) =>
            `<text x="${x}" y="${headingY + index * headline.size * 1.08}" text-anchor="${anchor}" font-family="${xml(input.brand.headingFont || "Arial")}" font-size="${headline.size}" font-weight="750" letter-spacing="-1.5" fill="${colours.foreground}">${xml(line)}</text>`,
        )
        .join("");
      const bodySize = Math.max(
        24,
        Math.round(Math.min(width, height) * 0.031),
      );
      const bodyStart =
        headingY +
        headline.lines.length * headline.size * 1.08 +
        bodySize * 1.4;
      const bodySvg = body.lines
        .map(
          (line, index) =>
            `<text x="${x}" y="${bodyStart + index * bodySize * 1.4}" text-anchor="${anchor}" font-family="${xml(input.brand.bodyFont || "Arial")}" font-size="${bodySize}" font-weight="450" fill="${colours.foreground}" opacity=".78">${xml(line)}</text>`,
        )
        .join("");
      const cta = input.callToAction
        ? `<g transform="translate(${input.alignment === "right" ? width - safe - 260 : input.alignment === "center" ? width / 2 - 130 : safe} ${height - safe - 72})"><rect width="260" height="72" rx="36" fill="${colours.accent}"/><text x="130" y="45" text-anchor="middle" font-family="${xml(input.brand.bodyFont || "Arial")}" font-size="22" font-weight="700" fill="#111">${xml(input.callToAction.slice(0, 42))}</text></g>`
        : "";
      const brand = `<text x="${safe}" y="${safe + 22}" font-family="${xml(input.brand.bodyFont || "Arial")}" font-size="20" font-weight="700" letter-spacing="2" fill="${colours.foreground}" opacity=".76">${xml(input.brand.name.toUpperCase())}</text>`;
      const overlay = Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="${colours.background}"${input.background ? ' opacity=".44"' : ""}/>${templateDecoration(input.template, width, height, colours.accent)}${brand}${headlineSvg}${bodySvg}${cta}</svg>`,
      );
      const composites: OverlayOptions[] = [];
      if (input.background) {
        const background = await sharp(input.background)
          .resize(width, height, {
            fit: "cover",
            position: input.focalPosition
              ? `${Math.round(input.focalPosition.x * 100)}% ${Math.round(input.focalPosition.y * 100)}%`
              : "centre",
          })
          .modulate({ brightness: input.colourMode === "light" ? 0.78 : 0.48 })
          .toBuffer();
        composites.push({ input: background, blend: "over" });
      }
      composites.push({
        input: overlay,
        blend: input.background ? "over" : "over",
      });
      if (input.logo && input.logoVisible !== false) {
        const logo = await sharp(input.logo)
          .resize({
            width: Math.round(width * 0.16),
            height: Math.round(height * 0.08),
            fit: "inside",
            withoutEnlargement: true,
          })
          .png()
          .toBuffer();
        composites.push({
          input: logo,
          left: width - safe - Math.round(width * 0.16),
          top: safe,
        });
      }
      const pipeline = sharp({
        create: { width, height, channels: 4, background: colours.background },
      }).composite(composites);
      const output = input.output ?? "png";
      const bytes =
        output === "jpeg"
          ? await pipeline
              .jpeg({ quality: input.quality ?? 92, mozjpeg: true })
              .toBuffer()
          : await pipeline.png({ compressionLevel: 9 }).toBuffer();
      return {
        bytes,
        width,
        height,
        mimeType: output === "jpeg" ? "image/jpeg" : "image/png",
        textMetrics: {
          headlineFontSize: headline.size,
          bodyFontSize: bodySize,
          overflow: headline.overflow || body.overflow,
        },
      };
    } catch (error) {
      throw new BrandForgeError(
        "static_rendering",
        "Sharp creative rendering failed.",
        false,
        "The creative could not be rendered. Try a shorter headline or another template.",
        { cause: error },
      );
    }
  }
}
