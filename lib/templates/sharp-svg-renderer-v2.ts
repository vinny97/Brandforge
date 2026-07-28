import "server-only";

import { createHash } from "node:crypto";

import sharp, { type OverlayOptions } from "sharp";

import { outputDimensions, type OutputFormat } from "@/lib/domain/types";
import type { SocialProvider } from "@/lib/social/capability-types";

import { validateCopyForTemplate, type TemplateCopyInput } from "./copy-contract";
import { supportsFormat, type CreativeTemplateDefinition } from "./contract";

export type TemplateBrandTokens = {
  name: string;
  primaryColour: string;
  accentColour: string;
  backgroundColour: string;
  foregroundColour: string;
  headingFont?: string;
  bodyFont?: string;
};

export type TemplateRenderV2Input = {
  template: CreativeTemplateDefinition;
  copy: TemplateCopyInput;
  format: OutputFormat;
  platform: SocialProvider;
  brand: TemplateBrandTokens;
  approvedImages?: Uint8Array[];
  logo?: Uint8Array;
  focalPosition?: { x: number; y: number };
  output?: "png" | "jpeg";
};

export type TemplateRenderMetadata = {
  rendererVersion: "sharp-svg-v2";
  templateId: string;
  templateVersion: number;
  format: OutputFormat;
  platform: SocialProvider;
  width: number;
  height: number;
  outputMimeType: "image/png" | "image/jpeg";
  copyHash: string;
  imageHashes: string[];
  logoHash?: string;
  textLines: Record<"headline" | "supportingText" | "cta", { lines: string[]; overflow: boolean }>;
  focalPosition: { x: number; y: number };
};

export type TemplateRenderV2Result = {
  bytes: Uint8Array;
  width: number;
  height: number;
  mimeType: "image/png" | "image/jpeg";
  metadata: TemplateRenderMetadata;
};

const hash = (value: Uint8Array | string) =>
  createHash("sha256").update(value).digest("hex");

const escapeXml = (value: string) =>
  value.replace(/[<>&'"]/g, (character) => ({
    "<": "&lt;",
    ">": "&gt;",
    "&": "&amp;",
    "'": "&apos;",
    '"': "&quot;",
  })[character]!);

function textLayer(input: {
  lines: string[];
  x: number;
  y: number;
  size: number;
  lineHeight: number;
  colour: string;
  font: string;
  weight: number;
  anchor?: "start" | "middle";
}) {
  return `<text x="${input.x}" y="${input.y}" text-anchor="${input.anchor ?? "start"}" font-family="${escapeXml(input.font)}" font-size="${input.size}" font-weight="${input.weight}" fill="${input.colour}">${input.lines.map((line, index) => `<tspan x="${input.x}" dy="${index ? input.lineHeight : 0}">${escapeXml(line)}</tspan>`).join("")}</text>`;
}

function decoration(rendererKey: string, width: number, height: number, accent: string) {
  const radius = Math.round(Math.min(width, height) * 0.14);
  if (rendererKey === "bold_frame")
    return `<rect x="42" y="42" width="${width - 84}" height="${height - 84}" rx="24" fill="none" stroke="${accent}" stroke-width="6"/>`;
  if (rendererKey === "modernist_grid")
    return `<path d="M${width / 2} 0V${height}M0 ${height / 2}H${width}" stroke="${accent}" stroke-width="2" opacity=".18"/>`;
  if (rendererKey === "kinetic_type")
    return `<path d="M0 ${height * 0.67} L${width} ${height * 0.5} V${height * 0.71} L0 ${height * 0.88}Z" fill="${accent}" opacity=".15"/>`;
  return `<circle cx="${width * 0.84}" cy="${height * 0.16}" r="${radius}" fill="${accent}" opacity=".2"/>`;
}

function assertRenderable(input: TemplateRenderV2Input) {
  if (input.template.status !== "QUALIFIED")
    throw new Error(`Template ${input.template.id} has not passed qualification.`);
  if (!supportsFormat(input.template, input.format, input.platform))
    throw new Error(`Template ${input.template.id} does not support ${input.platform} in ${input.format}.`);
  const copy = validateCopyForTemplate({ copy: input.copy, template: input.template });
  if (!copy.success)
    throw new Error(`Copy does not fit ${input.template.id}: ${copy.issues.map((issue) => issue.code).join(", ")}.`);
  if (
    input.approvedImages?.length &&
    (input.approvedImages.length < input.template.requirements.minImages ||
      input.approvedImages.length > input.template.requirements.maxImages)
  )
    throw new Error(`Template ${input.template.id} received an incompatible image count.`);
  if (!input.approvedImages?.length && !input.template.requirements.supportsNoImage)
    throw new Error(`Template ${input.template.id} requires approved imagery.`);
  return copy;
}

export class SharpSvgTemplateRendererV2 {
  async render(input: TemplateRenderV2Input): Promise<TemplateRenderV2Result> {
    const copy = assertRenderable(input);
    const { width, height } = outputDimensions[input.format];
    const focalPosition = input.focalPosition ?? { x: 0.5, y: 0.5 };
    const safe = Math.round(width * 0.075);
    const headingFont = input.brand.headingFont ?? "Arial";
    const bodyFont = input.brand.bodyFont ?? "Arial";
    const headlineSize = Math.round(Math.min(width, height) * 0.075);
    const supportingSize = Math.round(Math.min(width, height) * 0.031);
    const imageHeight = input.approvedImages?.length ? Math.round(height * 0.48) : 0;
    const headlineY = imageHeight ? imageHeight + safe + headlineSize : height * 0.37;
    const supportingY = headlineY + copy.wrapped.headline.lines.length * headlineSize * 1.07 + supportingSize * 1.4;
    const ctaWidth = Math.round(width * 0.24);
    const ctaHeight = Math.round(height * 0.053);
    const ctaX = safe;
    const ctaY = height - safe - ctaHeight;
    const foreground = input.brand.foregroundColour || "#FFFFFF";
    const background = input.brand.backgroundColour || "#171717";
    const backgroundOpacity = input.approvedImages?.length ? 0.56 : 1;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="${background}" opacity="${backgroundOpacity}"/>${decoration(input.template.layout.rendererKey, width, height, input.brand.accentColour)}${textLayer({ lines: [input.brand.name.toUpperCase()], x: safe, y: safe + 20, size: 20, lineHeight: 24, colour: foreground, font: bodyFont, weight: 700 })}${textLayer({ lines: copy.wrapped.headline.lines, x: safe, y: headlineY, size: headlineSize, lineHeight: Math.round(headlineSize * 1.07), colour: foreground, font: headingFont, weight: 750 })}${copy.wrapped.supportingText.lines.length ? textLayer({ lines: copy.wrapped.supportingText.lines, x: safe, y: supportingY, size: supportingSize, lineHeight: Math.round(supportingSize * 1.35), colour: foreground, font: bodyFont, weight: 400 }) : ""}${copy.wrapped.cta.lines.length ? `<rect x="${ctaX}" y="${ctaY}" width="${ctaWidth}" height="${ctaHeight}" rx="${ctaHeight / 2}" fill="${input.brand.primaryColour}"/>${textLayer({ lines: copy.wrapped.cta.lines, x: ctaX + ctaWidth / 2, y: ctaY + ctaHeight * 0.64, size: Math.round(ctaHeight * 0.35), lineHeight: 1, colour: "#FFFFFF", font: bodyFont, weight: 700, anchor: "middle" })}` : ""}</svg>`;
    const composites: OverlayOptions[] = [];
    if (input.approvedImages?.[0]) {
      const source = sharp(input.approvedImages[0]).rotate();
      const sourceMetadata = await source.metadata();
      if (!sourceMetadata.width || !sourceMetadata.height)
        throw new Error("Approved image dimensions could not be determined.");
      const scale = Math.max(width / sourceMetadata.width, imageHeight / sourceMetadata.height);
      const resizedWidth = Math.max(width, Math.round(sourceMetadata.width * scale));
      const resizedHeight = Math.max(imageHeight, Math.round(sourceMetadata.height * scale));
      const cropLeft = Math.round(Math.max(0, Math.min(resizedWidth - width, focalPosition.x * (resizedWidth - width))));
      const cropTop = Math.round(Math.max(0, Math.min(resizedHeight - imageHeight, focalPosition.y * (resizedHeight - imageHeight))));
      const image = await source
        .resize(resizedWidth, resizedHeight)
        .extract({ left: cropLeft, top: cropTop, width, height: imageHeight })
        .png()
        .toBuffer();
      composites.push({ input: image, top: 0, left: 0 });
    }
    composites.push({ input: Buffer.from(svg), top: 0, left: 0 });
    if (input.logo) {
      const logo = await sharp(input.logo)
        .resize({ width: Math.round(width * 0.15), height: Math.round(height * 0.07), fit: "inside", withoutEnlargement: true })
        .png()
        .toBuffer();
      composites.push({ input: logo, left: width - safe - Math.round(width * 0.15), top: safe });
    }
    const pipeline = sharp({ create: { width, height, channels: 4, background } }).composite(composites);
    const output = input.output ?? "png";
    const bytes = output === "jpeg"
      ? await pipeline.jpeg({ quality: 92, mozjpeg: true }).toBuffer()
      : await pipeline.png({ compressionLevel: 9 }).toBuffer();
    const mimeType = output === "jpeg" ? "image/jpeg" : "image/png";
    return {
      bytes,
      width,
      height,
      mimeType,
      metadata: {
        rendererVersion: "sharp-svg-v2",
        templateId: input.template.id,
        templateVersion: input.template.version,
        format: input.format,
        platform: input.platform,
        width,
        height,
        outputMimeType: mimeType,
        copyHash: hash(JSON.stringify(copy.copy)),
        imageHashes: (input.approvedImages ?? []).map(hash),
        ...(input.logo ? { logoHash: hash(input.logo) } : {}),
        textLines: copy.wrapped,
        focalPosition,
      },
    };
  }
}
