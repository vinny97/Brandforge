import "server-only";

import { createHash } from "node:crypto";

import sharp, { type OverlayOptions } from "sharp";

import { outputDimensions, type OutputFormat } from "@/lib/domain/types";
import type { SocialProvider } from "@/lib/social/capability-types";
import { createHash as createAssetHash } from "node:crypto";

import { fontTokenIdForServerIdentifier } from "@/lib/creative-editor/font-registry";
import { resolveBenefitChecklistTemplateLayout } from "@/lib/creative-editor/benefit-checklist-resolver";
import { resolvePedestalTemplateLayout } from "@/lib/creative-editor/pedestal-resolver";
import {
  editableDocumentToSharpRenderSpec,
  renderSharpCreativeSpec,
} from "@/lib/creative-editor/sharp-render-spec";

import {
  validateCopyForTemplate,
  type TemplateCopyInput,
} from "./copy-contract";
import { supportsFormat, type CreativeTemplateDefinition } from "./contract";
import { renderClinicalBeforeAfterGrid } from "./imported/clinical-before-after-grid";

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
  approvedImageAssetIds?: string[];
  logoAssetId?: string;
  focalPosition?: { x: number; y: number };
  /** Keep evidence screenshots intact within the template image region. */
  imageFit?: "cover" | "contain";
  variant?: "WARM" | "NIGHT" | "TRANSPARENT_PRODUCT";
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
  textLines: Record<
    "headline" | "supportingText" | "cta",
    { lines: string[]; overflow: boolean }
  >;
  textBoxes?: Record<
    "headline" | "supportingText" | "cta",
    {
      x: number;
      y: number;
      width: number;
      height: number;
      maximumWidth: number;
      maximumHeight: number;
      fontSize: number;
    }
  >;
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

function stableRenderOnlyAssetId(bytes: Uint8Array) {
  const value = createAssetHash("sha256").update(bytes).digest("hex");
  return `${value.slice(0, 8)}-${value.slice(8, 12)}-4${value.slice(13, 16)}-8${value.slice(17, 20)}-${value.slice(20, 32)}`;
}

const escapeXml = (value: string) =>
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

type MeasuredText = {
  lines: string[];
  overflow: boolean;
  fontSize: number;
  lineHeight: number;
  width: number;
  height: number;
};

async function measureLine(
  value: string,
  font: string,
  fontSize: number,
  weight: number,
) {
  if (!value) return 0;
  const fontDescription = `${font} ${weight >= 600 ? "Bold " : ""}${fontSize}`;
  const metadata = await sharp({
    text: {
      text: escapeXml(value),
      font: fontDescription,
      dpi: 72,
      rgba: true,
      wrap: "none",
    },
  }).metadata();
  return metadata.width ?? 0;
}

async function wrapAtMeasuredWidth(input: {
  value: string;
  font: string;
  fontSize: number;
  weight: number;
  maximumWidth: number;
  maximumLines: number;
  lineHeightMultiplier: number;
}): Promise<MeasuredText> {
  const words = input.value.trim().split(/\s+/).filter(Boolean);
  if (!words.length)
    return {
      lines: [],
      overflow: false,
      fontSize: input.fontSize,
      lineHeight: Math.round(input.fontSize * input.lineHeightMultiplier),
      width: 0,
      height: 0,
    };
  const tokens: string[] = [];
  for (const word of words) {
    if (
      (await measureLine(word, input.font, input.fontSize, input.weight)) <=
      input.maximumWidth
    ) {
      tokens.push(word);
      continue;
    }
    let token = "";
    for (const character of word) {
      const candidate = `${token}${character}`;
      if (
        token &&
        (await measureLine(
          candidate,
          input.font,
          input.fontSize,
          input.weight,
        )) > input.maximumWidth
      ) {
        tokens.push(token);
        token = character;
      } else {
        token = candidate;
      }
    }
    if (token) tokens.push(token);
  }
  const lines: string[] = [];
  let line = "";
  for (const token of tokens) {
    const candidate = line ? `${line} ${token}` : token;
    if (
      (await measureLine(
        candidate,
        input.font,
        input.fontSize,
        input.weight,
      )) <= input.maximumWidth
    ) {
      line = candidate;
      continue;
    }
    if (line) lines.push(line);
    line = token;
  }
  if (line) lines.push(line);
  const visibleLines = lines.slice(0, input.maximumLines);
  const widths = await Promise.all(
    visibleLines.map((value) =>
      measureLine(value, input.font, input.fontSize, input.weight),
    ),
  );
  const lineHeight = Math.round(input.fontSize * input.lineHeightMultiplier);
  return {
    lines: visibleLines,
    overflow: lines.length > input.maximumLines,
    fontSize: input.fontSize,
    lineHeight,
    width: Math.max(0, ...widths),
    height: visibleLines.length * lineHeight,
  };
}

async function fitMeasuredText(input: {
  value: string;
  font: string;
  weight: number;
  maximumWidth: number;
  maximumHeight: number;
  maximumLines: number;
  minimumFontSize: number;
  maximumFontSize: number;
  lineHeightMultiplier: number;
}) {
  let smallest: MeasuredText | undefined;
  for (
    let fontSize = input.maximumFontSize;
    fontSize >= input.minimumFontSize;
    fontSize -= 2
  ) {
    const measured = await wrapAtMeasuredWidth({ ...input, fontSize });
    smallest = measured;
    if (
      !measured.overflow &&
      measured.width <= input.maximumWidth &&
      measured.height <= input.maximumHeight
    )
      return measured;
  }
  return {
    ...(smallest ?? {
      lines: [],
      fontSize: input.minimumFontSize,
      lineHeight: Math.round(
        input.minimumFontSize * input.lineHeightMultiplier,
      ),
      width: 0,
      height: 0,
    }),
    overflow: true,
  };
}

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

function decoration(
  rendererKey: string,
  width: number,
  height: number,
  accent: string,
) {
  const radius = Math.round(Math.min(width, height) * 0.14);
  if (rendererKey === "bold_frame")
    return `<rect x="42" y="42" width="${width - 84}" height="${height - 84}" rx="24" fill="none" stroke="${accent}" stroke-width="6"/>`;
  if (rendererKey === "pedestal_product")
    return `<ellipse cx="${width * 0.5}" cy="${height * 0.77}" rx="${width * 0.32}" ry="${height * 0.08}" fill="${accent}" opacity=".24"/><path d="M${width * 0.18} ${height * 0.81}H${width * 0.82}" stroke="${accent}" stroke-width="3" opacity=".55"/>`;
  if (rendererKey === "modernist_grid")
    return `<path d="M${width / 2} 0V${height}M0 ${height / 2}H${width}" stroke="${accent}" stroke-width="2" opacity=".18"/>`;
  if (rendererKey === "kinetic_type")
    return `<path d="M0 ${height * 0.67} L${width} ${height * 0.5} V${height * 0.71} L0 ${height * 0.88}Z" fill="${accent}" opacity=".15"/>`;
  return `<circle cx="${width * 0.84}" cy="${height * 0.16}" r="${radius}" fill="${accent}" opacity=".2"/>`;
}

function assertRenderable(input: TemplateRenderV2Input) {
  if (
    input.template.status !== "APPROVED" &&
    input.template.status !== "ONBOARDING_APPROVED"
  )
    throw new Error(
      `Template ${input.template.id} has not passed qualification.`,
    );
  if (!supportsFormat(input.template, input.format, input.platform))
    throw new Error(
      `Template ${input.template.id} does not support ${input.platform} in ${input.format}.`,
    );
  const copy = validateCopyForTemplate({
    copy: input.copy,
    template: input.template,
  });
  if (!copy.success)
    throw new Error(
      `Copy does not fit ${input.template.id}: ${copy.issues.map((issue) => issue.code).join(", ")}.`,
    );
  if (
    input.approvedImages?.length &&
    (input.approvedImages.length < input.template.requirements.minImages ||
      input.approvedImages.length > input.template.requirements.maxImages)
  )
    throw new Error(
      `Template ${input.template.id} received an incompatible image count.`,
    );
  if (
    !input.approvedImages?.length &&
    !input.template.requirements.supportsNoImage
  )
    throw new Error(`Template ${input.template.id} requires approved imagery.`);
  return copy;
}

export class SharpSvgTemplateRendererV2 {
  async render(input: TemplateRenderV2Input): Promise<TemplateRenderV2Result> {
    const copy = assertRenderable(input);
    if (input.template.layout.rendererKey === "before_after_proof_grid") {
      if (input.format !== "INSTAGRAM_PORTRAIT")
        throw new Error(
          "Before / After Proof Grid is currently rendered at its validated 4:5 format only.",
        );
      const [hero, before, after] = input.approvedImages ?? [];
      if (!hero || !before || !after)
        throw new Error(
          "Before / After Proof Grid requires hero, before, and after assets in that order.",
        );
      const rendered = await renderClinicalBeforeAfterGrid({
        headline: copy.copy.headline,
        body_text: copy.copy.supportingText || "",
        product_image: hero,
        before_image: before,
        after_image: after,
        before_label: "before",
        after_label: "after",
        graphic_overlay_color: input.brand.accentColour,
      });
      return {
        bytes: rendered.bytes,
        width: rendered.width,
        height: rendered.height,
        mimeType: "image/png",
        metadata: {
          rendererVersion: "sharp-svg-v2",
          templateId: input.template.id,
          templateVersion: input.template.version,
          format: input.format,
          platform: input.platform,
          width: rendered.width,
          height: rendered.height,
          outputMimeType: "image/png",
          copyHash: hash(JSON.stringify(copy.copy)),
          imageHashes: [hash(hero), hash(before), hash(after)],
          textLines: {
            headline: {
              lines: rendered.qaInput.headline.lines,
              overflow: false,
            },
            supportingText: {
              lines: rendered.qaInput.body.lines,
              overflow: false,
            },
            cta: { lines: [], overflow: false },
          },
          focalPosition: { x: 0.5, y: 0.5 },
        },
      };
    }
    if (input.template.layout.rendererKey === "benefit_checklist") {
      const layout = await resolveBenefitChecklistTemplateLayout({
        templateId: input.template.id,
        templateVersion: input.template.version,
        format: input.format,
        platform: input.platform,
        copy: copy.copy,
        brand: {
          name: input.brand.name,
          primaryColour: input.brand.primaryColour,
          accentColour: input.brand.accentColour,
          backgroundColour: input.brand.backgroundColour,
          foregroundColour: input.brand.foregroundColour,
          headingFontToken: fontTokenIdForServerIdentifier(
            input.brand.headingFont,
          ),
          bodyFontToken: fontTokenIdForServerIdentifier(input.brand.bodyFont),
        },
      });
      const rendered = await renderSharpCreativeSpec({
        spec: editableDocumentToSharpRenderSpec(layout, input.output ?? "png"),
        assets: new Map(),
      });
      const textLayers = layout.layers.filter((layer) => layer.type === "TEXT");
      const textFor = (key: string) => {
        const layer = textLayers.find(
          (candidate) => candidate.binding.templateElementKey === key,
        );
        if (!layer || layer.type !== "TEXT")
          throw new Error(`Benefit checklist layout is missing ${key}.`);
        return layer;
      };
      const headline = textFor("headline");
      const supporting = textFor("proofPoint0");
      const cta = textFor("cta");
      return {
        ...rendered,
        metadata: {
          rendererVersion: "sharp-svg-v2",
          templateId: input.template.id,
          templateVersion: input.template.version,
          format: input.format,
          platform: input.platform,
          width: rendered.width,
          height: rendered.height,
          outputMimeType: rendered.mimeType,
          copyHash: hash(JSON.stringify(copy.copy)),
          imageHashes: [],
          textLines: {
            headline: { lines: headline.text.measuredLines, overflow: false },
            supportingText: {
              lines: supporting.text.measuredLines,
              overflow: false,
            },
            cta: { lines: cta.text.measuredLines, overflow: false },
          },
          textBoxes: {
            headline: {
              x: headline.geometry.x,
              y: headline.geometry.y,
              width: headline.text.measuredWidth,
              height: headline.text.measuredHeight,
              maximumWidth: headline.geometry.width,
              maximumHeight: headline.geometry.height,
              fontSize: headline.text.fontSize,
            },
            supportingText: {
              x: supporting.geometry.x,
              y: supporting.geometry.y,
              width: supporting.text.measuredWidth,
              height: supporting.text.measuredHeight,
              maximumWidth: supporting.geometry.width,
              maximumHeight: supporting.geometry.height,
              fontSize: supporting.text.fontSize,
            },
            cta: {
              x: cta.geometry.x,
              y: cta.geometry.y,
              width: cta.text.measuredWidth,
              height: cta.text.measuredHeight,
              maximumWidth: cta.geometry.width,
              maximumHeight: cta.geometry.height,
              fontSize: cta.text.fontSize,
            },
          },
          focalPosition: { x: 0.5, y: 0.5 },
        },
      };
    }
    if (input.template.layout.rendererKey === "pedestal_product") {
      const sourceBytes = input.approvedImages?.[0];
      if (!sourceBytes)
        throw new Error("The pedestal pilot requires one approved image.");
      const sourceMetadata = await sharp(sourceBytes).rotate().metadata();
      if (!sourceMetadata.width || !sourceMetadata.height)
        throw new Error("Approved image dimensions could not be determined.");
      const sourceAssetId =
        input.approvedImageAssetIds?.[0] ??
        stableRenderOnlyAssetId(sourceBytes);
      let logoAsset: { id: string; width: number; height: number } | undefined;
      if (input.logo) {
        const logoMetadata = await sharp(input.logo).rotate().metadata();
        if (!logoMetadata.width || !logoMetadata.height)
          throw new Error("Logo dimensions could not be determined.");
        logoAsset = {
          id: input.logoAssetId ?? stableRenderOnlyAssetId(input.logo),
          width: logoMetadata.width,
          height: logoMetadata.height,
        };
      }
      const layout = await resolvePedestalTemplateLayout({
        templateId: input.template.id,
        templateVersion: input.template.version,
        format: input.format,
        platform: input.platform,
        copy: copy.copy,
        selectedAsset: {
          id: sourceAssetId,
          width: sourceMetadata.width,
          height: sourceMetadata.height,
        },
        ...(logoAsset ? { logoAsset } : {}),
        brand: {
          name: input.brand.name,
          primaryColour: input.brand.primaryColour,
          accentColour: input.brand.accentColour,
          backgroundColour: input.brand.backgroundColour,
          foregroundColour: input.brand.foregroundColour,
          headingFontToken: fontTokenIdForServerIdentifier(
            input.brand.headingFont,
          ),
          bodyFontToken: fontTokenIdForServerIdentifier(input.brand.bodyFont),
        },
        focalPoint: input.focalPosition,
        variant: input.variant,
      });
      const spec = editableDocumentToSharpRenderSpec(
        layout,
        input.output ?? "png",
      );
      const assets = new Map<string, Uint8Array>([
        [sourceAssetId, sourceBytes],
        ...(input.logo && logoAsset
          ? ([[logoAsset.id, input.logo]] as Array<[string, Uint8Array]>)
          : []),
      ]);
      const rendered = await renderSharpCreativeSpec({ spec, assets });
      const textForRole = (role: "HEADLINE" | "BODY_TEXT" | "CTA") => {
        const layer = layout.layers.find(
          (candidate) =>
            candidate.type === "TEXT" && candidate.semanticRole === role,
        );
        if (!layer || layer.type !== "TEXT")
          throw new Error(`Resolved pedestal layout is missing ${role}.`);
        return layer;
      };
      const headline = textForRole("HEADLINE");
      const supporting = textForRole("BODY_TEXT");
      const cta = textForRole("CTA");
      const textBoxes = Object.fromEntries(
        [
          ["headline", headline],
          ["supportingText", supporting],
          ["cta", cta],
        ].map(([name, layer]) => {
          const textLayer = layer as typeof headline;
          return [
            name,
            {
              x: textLayer.geometry.x,
              y: textLayer.geometry.y,
              width: textLayer.text.measuredWidth,
              height: textLayer.text.measuredHeight,
              maximumWidth:
                textLayer.semanticRole === "CTA"
                  ? Math.round(textLayer.geometry.width * 0.82)
                  : textLayer.geometry.width,
              maximumHeight: textLayer.geometry.height,
              fontSize: textLayer.text.fontSize,
            },
          ];
        }),
      ) as NonNullable<TemplateRenderMetadata["textBoxes"]>;
      return {
        ...rendered,
        metadata: {
          rendererVersion: "sharp-svg-v2",
          templateId: input.template.id,
          templateVersion: input.template.version,
          format: input.format,
          platform: input.platform,
          width: rendered.width,
          height: rendered.height,
          outputMimeType: rendered.mimeType,
          copyHash: hash(JSON.stringify(copy.copy)),
          imageHashes: [hash(sourceBytes)],
          ...(input.logo ? { logoHash: hash(input.logo) } : {}),
          textLines: {
            headline: {
              lines: headline.text.measuredLines,
              overflow: headline.text.overflow,
            },
            supportingText: {
              lines: supporting.text.measuredLines,
              overflow: supporting.text.overflow,
            },
            cta: {
              lines: cta.text.measuredLines,
              overflow: cta.text.overflow,
            },
          },
          textBoxes,
          focalPosition: input.focalPosition ?? { x: 0.5, y: 0.5 },
        },
      };
    }
    const { width, height } = outputDimensions[input.format];
    const focalPosition = input.focalPosition ?? { x: 0.5, y: 0.5 };
    const safe = Math.round(width * 0.075);
    const headingFont = input.brand.headingFont ?? "Arial";
    const bodyFont = input.brand.bodyFont ?? "Arial";
    const headlineSize = Math.round(Math.min(width, height) * 0.075);
    const supportingSize = Math.round(Math.min(width, height) * 0.031);
    const imageHeight = input.approvedImages?.length
      ? Math.round(height * 0.48)
      : 0;
    const headlineY = imageHeight
      ? imageHeight + safe + headlineSize
      : height * 0.37;
    const ctaWidth = Math.round(width * 0.24);
    const ctaHeight = Math.round(height * 0.053);
    const ctaX = safe;
    const ctaY = height - safe - ctaHeight;
    const foreground = input.brand.foregroundColour || "#FFFFFF";
    const background = input.brand.backgroundColour || "#171717";
    const backgroundOpacity = input.approvedImages?.length ? 0.56 : 1;
    const configuredRegions = input.template.layout.textRegions?.find(
      (regions) => regions.format === input.format,
    );
    const defaultTextWidth = width - safe * 2;
    const defaultHeadline = await fitMeasuredText({
      value: copy.copy.headline,
      font: headingFont,
      weight: 750,
      maximumWidth: defaultTextWidth,
      maximumHeight: Math.round((ctaY - headlineY) * 0.55),
      maximumLines: input.template.textConstraints.headlineMaxLines,
      minimumFontSize: Math.max(28, Math.round(headlineSize * 0.5)),
      maximumFontSize: headlineSize,
      lineHeightMultiplier: 1.08,
    });
    const defaultSupportingY =
      headlineY + defaultHeadline.height + Math.round(supportingSize * 1.25);
    const defaultSupporting = await fitMeasuredText({
      value: copy.copy.supportingText ?? "",
      font: bodyFont,
      weight: 400,
      maximumWidth: defaultTextWidth,
      maximumHeight: Math.max(0, ctaY - defaultSupportingY - supportingSize),
      maximumLines: input.template.textConstraints.supportingTextMaxLines,
      minimumFontSize: Math.max(18, Math.round(supportingSize * 0.72)),
      maximumFontSize: supportingSize,
      lineHeightMultiplier: 1.35,
    });
    const defaultCta = await fitMeasuredText({
      value: copy.copy.cta ?? "",
      font: bodyFont,
      weight: 700,
      maximumWidth: Math.round(ctaWidth * 0.82),
      maximumHeight: ctaHeight,
      maximumLines: 1,
      minimumFontSize: Math.max(14, Math.round(ctaHeight * 0.22)),
      maximumFontSize: Math.round(ctaHeight * 0.35),
      lineHeightMultiplier: 1,
    });
    let renderedLines = {
      headline: {
        lines: defaultHeadline.lines,
        overflow: defaultHeadline.overflow,
      },
      supportingText: {
        lines: defaultSupporting.lines,
        overflow: defaultSupporting.overflow,
      },
      cta: { lines: defaultCta.lines, overflow: defaultCta.overflow },
    };
    let textBoxes: TemplateRenderMetadata["textBoxes"] = {
      headline: {
        x: safe,
        y: headlineY,
        width: defaultHeadline.width,
        height: defaultHeadline.height,
        maximumWidth: defaultTextWidth,
        maximumHeight: Math.round((ctaY - headlineY) * 0.55),
        fontSize: defaultHeadline.fontSize,
      },
      supportingText: {
        x: safe,
        y: defaultSupportingY,
        width: defaultSupporting.width,
        height: defaultSupporting.height,
        maximumWidth: defaultTextWidth,
        maximumHeight: Math.max(0, ctaY - defaultSupportingY - supportingSize),
        fontSize: defaultSupporting.fontSize,
      },
      cta: {
        x: ctaX,
        y: ctaY,
        width: defaultCta.width,
        height: defaultCta.height,
        maximumWidth: Math.round(ctaWidth * 0.82),
        maximumHeight: ctaHeight,
        fontSize: defaultCta.fontSize,
      },
    };
    let headlineLayer = textLayer({
      lines: defaultHeadline.lines,
      x: safe,
      y: headlineY,
      size: defaultHeadline.fontSize,
      lineHeight: defaultHeadline.lineHeight,
      colour: foreground,
      font: headingFont,
      weight: 750,
    });
    let supportingLayer = defaultSupporting.lines.length
      ? textLayer({
          lines: defaultSupporting.lines,
          x: safe,
          y: defaultSupportingY,
          size: defaultSupporting.fontSize,
          lineHeight: defaultSupporting.lineHeight,
          colour: foreground,
          font: bodyFont,
          weight: 400,
        })
      : "";
    let ctaLayer = defaultCta.lines.length
      ? `<rect x="${ctaX}" y="${ctaY}" width="${ctaWidth}" height="${ctaHeight}" rx="${ctaHeight / 2}" fill="${input.brand.primaryColour}"/>${textLayer({ lines: defaultCta.lines, x: ctaX + ctaWidth / 2, y: ctaY + ctaHeight * 0.64, size: defaultCta.fontSize, lineHeight: defaultCta.lineHeight, colour: "#FFFFFF", font: bodyFont, weight: 700, anchor: "middle" })}`
      : "";
    if (configuredRegions) {
      const toPixels = (region: typeof configuredRegions.headline) => ({
        x: Math.round(region.x * width),
        y: Math.round(region.y * height),
        width: Math.round(region.width * width),
        height: Math.round(region.height * height),
      });
      const headlineRegion = toPixels(configuredRegions.headline);
      const supportingRegion = toPixels(configuredRegions.supportingText);
      const ctaRegion = toPixels(configuredRegions.cta);
      const measuredHeadline = await fitMeasuredText({
        value: copy.copy.headline,
        font: headingFont,
        weight: 750,
        maximumWidth: headlineRegion.width,
        maximumHeight: headlineRegion.height,
        maximumLines: input.template.textConstraints.headlineMaxLines,
        minimumFontSize: configuredRegions.headline.minimumFontSize,
        maximumFontSize: configuredRegions.headline.maximumFontSize,
        lineHeightMultiplier: 1.08,
      });
      const measuredSupporting = await fitMeasuredText({
        value: copy.copy.supportingText ?? "",
        font: bodyFont,
        weight: 400,
        maximumWidth: supportingRegion.width,
        maximumHeight: supportingRegion.height,
        maximumLines: input.template.textConstraints.supportingTextMaxLines,
        minimumFontSize: configuredRegions.supportingText.minimumFontSize,
        maximumFontSize: configuredRegions.supportingText.maximumFontSize,
        lineHeightMultiplier: 1.35,
      });
      const measuredCta = await fitMeasuredText({
        value: copy.copy.cta ?? "",
        font: bodyFont,
        weight: 700,
        maximumWidth: Math.round(ctaRegion.width * 0.82),
        maximumHeight: ctaRegion.height,
        maximumLines: 1,
        minimumFontSize: configuredRegions.cta.minimumFontSize,
        maximumFontSize: configuredRegions.cta.maximumFontSize,
        lineHeightMultiplier: 1,
      });
      renderedLines = {
        headline: {
          lines: measuredHeadline.lines,
          overflow: measuredHeadline.overflow,
        },
        supportingText: {
          lines: measuredSupporting.lines,
          overflow: measuredSupporting.overflow,
        },
        cta: { lines: measuredCta.lines, overflow: measuredCta.overflow },
      };
      textBoxes = {
        headline: {
          ...headlineRegion,
          width: measuredHeadline.width,
          height: measuredHeadline.height,
          maximumWidth: headlineRegion.width,
          maximumHeight: headlineRegion.height,
          fontSize: measuredHeadline.fontSize,
        },
        supportingText: {
          ...supportingRegion,
          width: measuredSupporting.width,
          height: measuredSupporting.height,
          maximumWidth: supportingRegion.width,
          maximumHeight: supportingRegion.height,
          fontSize: measuredSupporting.fontSize,
        },
        cta: {
          ...ctaRegion,
          width: measuredCta.width,
          height: measuredCta.height,
          maximumWidth: Math.round(ctaRegion.width * 0.82),
          maximumHeight: ctaRegion.height,
          fontSize: measuredCta.fontSize,
        },
      };
      headlineLayer = textLayer({
        lines: measuredHeadline.lines,
        x: headlineRegion.x,
        y: headlineRegion.y + measuredHeadline.fontSize,
        size: measuredHeadline.fontSize,
        lineHeight: measuredHeadline.lineHeight,
        colour: foreground,
        font: headingFont,
        weight: 750,
      });
      supportingLayer = measuredSupporting.lines.length
        ? textLayer({
            lines: measuredSupporting.lines,
            x: supportingRegion.x,
            y: supportingRegion.y + measuredSupporting.fontSize,
            size: measuredSupporting.fontSize,
            lineHeight: measuredSupporting.lineHeight,
            colour: foreground,
            font: bodyFont,
            weight: 400,
          })
        : "";
      ctaLayer = measuredCta.lines.length
        ? `<rect x="${ctaRegion.x}" y="${ctaRegion.y}" width="${ctaRegion.width}" height="${ctaRegion.height}" rx="${ctaRegion.height / 2}" fill="${input.brand.primaryColour}"/>${textLayer({ lines: measuredCta.lines, x: ctaRegion.x + ctaRegion.width / 2, y: ctaRegion.y + ctaRegion.height * 0.64, size: measuredCta.fontSize, lineHeight: 1, colour: "#FFFFFF", font: bodyFont, weight: 700, anchor: "middle" })}`
        : "";
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="${background}" opacity="${backgroundOpacity}"/>${decoration(input.template.layout.rendererKey, width, height, input.brand.accentColour)}${textLayer({ lines: [input.brand.name.toUpperCase()], x: safe, y: safe + 20, size: 20, lineHeight: 24, colour: foreground, font: bodyFont, weight: 700 })}${headlineLayer}${supportingLayer}${ctaLayer}</svg>`;
    const composites: OverlayOptions[] = [];
    if (input.approvedImages?.[0]) {
      const source = sharp(input.approvedImages[0]).rotate();
      const sourceMetadata = await source.metadata();
      if (!sourceMetadata.width || !sourceMetadata.height)
        throw new Error("Approved image dimensions could not be determined.");
      const image =
        input.imageFit === "contain"
          ? await source
              .resize({
                width,
                height: imageHeight,
                fit: "contain",
                background,
              })
              .png()
              .toBuffer()
          : await (async () => {
              const scale = Math.max(
                width / sourceMetadata.width,
                imageHeight / sourceMetadata.height,
              );
              const resizedWidth = Math.max(
                width,
                Math.round(sourceMetadata.width * scale),
              );
              const resizedHeight = Math.max(
                imageHeight,
                Math.round(sourceMetadata.height * scale),
              );
              const cropLeft = Math.round(
                Math.max(
                  0,
                  Math.min(
                    resizedWidth - width,
                    focalPosition.x * (resizedWidth - width),
                  ),
                ),
              );
              const cropTop = Math.round(
                Math.max(
                  0,
                  Math.min(
                    resizedHeight - imageHeight,
                    focalPosition.y * (resizedHeight - imageHeight),
                  ),
                ),
              );
              return source
                .resize(resizedWidth, resizedHeight)
                .extract({
                  left: cropLeft,
                  top: cropTop,
                  width,
                  height: imageHeight,
                })
                .png()
                .toBuffer();
            })();
      composites.push({ input: image, top: 0, left: 0 });
    }
    composites.push({ input: Buffer.from(svg), top: 0, left: 0 });
    if (input.logo) {
      const logo = await sharp(input.logo)
        .resize({
          width: Math.round(width * 0.15),
          height: Math.round(height * 0.07),
          fit: "inside",
          withoutEnlargement: true,
        })
        .png()
        .toBuffer();
      composites.push({
        input: logo,
        left: width - safe - Math.round(width * 0.15),
        top: safe,
      });
    }
    const pipeline = sharp({
      create: { width, height, channels: 4, background },
    }).composite(composites);
    const output = input.output ?? "png";
    const bytes =
      output === "jpeg"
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
        textLines: renderedLines,
        ...(textBoxes ? { textBoxes } : {}),
        focalPosition,
      },
    };
  }
}
