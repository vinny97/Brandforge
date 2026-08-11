import "server-only";

import { outputDimensions, type OutputFormat } from "@/lib/domain/types";
import type { SocialProvider } from "@/lib/social/capability-types";
import {
  validateCopyForTemplate,
  type TemplateCopy,
} from "@/lib/templates/copy-contract";
import { pilotTemplateDefinitions } from "@/lib/templates/pilot-template-definitions";

import {
  resolvedCreativeLayoutSchema,
  type EditableCreativeLayerV1,
  type ResolvedCreativeLayoutV1,
} from "./contracts";
import { requireFontToken } from "./font-registry";
import { stableLayerId } from "./stable-identity";
import { fitMeasuredText } from "./text-measurement";

export const PEDESTAL_TEMPLATE_ID = "pedestal-product-pilot";
export const PEDESTAL_TEMPLATE_VERSION = 2;

type PedestalAsset = {
  id: string;
  width: number;
  height: number;
};

type PedestalBrandTokens = {
  name: string;
  primaryColour: string;
  accentColour: string;
  backgroundColour: string;
  foregroundColour: string;
  headingFontToken?: string;
  bodyFontToken?: string;
};

function formatAspectRatio(format: OutputFormat) {
  if (format === "INSTAGRAM_SQUARE") return "1:1";
  if (format === "INSTAGRAM_PORTRAIT") return "4:5";
  throw new Error(`The pedestal pilot does not support ${format}.`);
}

function fullCropForCover(input: {
  sourceWidth: number;
  sourceHeight: number;
  targetWidth: number;
  targetHeight: number;
  focalPoint: { x: number; y: number };
}) {
  const sourceRatio = input.sourceWidth / input.sourceHeight;
  const targetRatio = input.targetWidth / input.targetHeight;
  if (sourceRatio > targetRatio) {
    const width = targetRatio / sourceRatio;
    return {
      x: Number((input.focalPoint.x * (1 - width)).toFixed(6)),
      y: 0,
      width: Number(width.toFixed(6)),
      height: 1,
    };
  }
  const height = sourceRatio / targetRatio;
  return {
    x: 0,
    y: Number((input.focalPoint.y * (1 - height)).toFixed(6)),
    width: 1,
    height: Number(height.toFixed(6)),
  };
}

function constraints(input: {
  required?: boolean;
  permanentlyLocked?: boolean;
  movable?: boolean;
  resizable?: boolean;
  hideable?: boolean;
  replaceable?: boolean;
  safeBounds?: { x: number; y: number; width: number; height: number };
  allowedFontTokens?: string[];
  allowedColourTokens?: string[];
}) {
  const permanentlyLocked = input.permanentlyLocked ?? false;
  return {
    movable: !permanentlyLocked && (input.movable ?? true),
    resizable: !permanentlyLocked && (input.resizable ?? true),
    rotatable: false,
    deletable: false,
    hideable: !permanentlyLocked && (input.hideable ?? false),
    reorderable: false,
    replaceable: input.replaceable ?? false,
    permanentlyLocked,
    required: input.required ?? true,
    ...(input.safeBounds ? { safeBounds: input.safeBounds } : {}),
    ...(input.allowedFontTokens
      ? { allowedFontTokens: input.allowedFontTokens }
      : {}),
    ...(input.allowedColourTokens
      ? { allowedColourTokens: input.allowedColourTokens }
      : {}),
  };
}

function geometry(bounds: {
  x: number;
  y: number;
  width: number;
  height: number;
}) {
  return {
    ...bounds,
    rotation: 0,
    scaleX: 1 as const,
    scaleY: 1 as const,
    origin: "TOP_LEFT" as const,
    rotationOrigin: "CENTRE" as const,
  };
}

async function measuredTextLayer(input: {
  id: string;
  role: "LOGO" | "HEADLINE" | "BODY_TEXT" | "CTA";
  name: string;
  elementKey: string;
  value: string;
  copyField?: "headline" | "supportingText" | "cta";
  bounds: { x: number; y: number; width: number; height: number };
  fontToken: string;
  fontSize: number;
  minimumFontSize: number;
  weight: number;
  lineHeight: number;
  maximumLines: number;
  alignment: "LEFT" | "CENTER" | "RIGHT";
  verticalAlignment: "TOP" | "CENTER";
  colourToken: string;
  backgroundColourToken?: string;
  editable: boolean;
}) {
  const font = requireFontToken(input.fontToken, {
    editor: true,
    weight: input.weight,
  });
  const measured = await fitMeasuredText({
    value: input.value,
    font: font.serverFontIdentifier,
    weight: input.weight,
    maximumWidth:
      input.role === "CTA"
        ? Math.round(input.bounds.width * 0.82)
        : input.bounds.width,
    maximumHeight: input.bounds.height,
    maximumLines: input.maximumLines,
    minimumFontSize: input.minimumFontSize,
    maximumFontSize: input.fontSize,
    lineHeight: input.lineHeight,
    overflowStrategy: "FIT_WITHIN_LIMITS",
  });
  if (measured.overflow)
    throw new Error(`${input.name} does not fit the pedestal template bounds.`);
  return {
    id: input.id,
    semanticRole: input.role,
    type: "TEXT",
    name: input.name,
    geometry: geometry(input.bounds),
    zIndex:
      input.role === "LOGO"
        ? 4
        : input.role === "HEADLINE"
          ? 5
          : input.role === "BODY_TEXT"
            ? 6
            : 7,
    visible: Boolean(input.value),
    locked: !input.editable,
    constraints: constraints({
      permanentlyLocked: !input.editable,
      movable: input.editable,
      resizable: input.editable,
      hideable: input.role === "BODY_TEXT",
      safeBounds: input.bounds,
      allowedFontTokens: [input.fontToken],
      allowedColourTokens: [
        input.colourToken,
        ...(input.backgroundColourToken ? [input.backgroundColourToken] : []),
      ],
    }),
    binding: {
      templateElementKey: input.elementKey,
      ...(input.copyField ? { copyField: input.copyField } : {}),
    },
    text: {
      value: input.value,
      fontToken: input.fontToken,
      fontSize: measured.fontSize,
      minimumFontSize: input.minimumFontSize,
      weight: input.weight,
      lineHeight: input.lineHeight,
      letterSpacing: 0,
      alignment: input.alignment,
      verticalAlignment: input.verticalAlignment,
      maximumLines: input.maximumLines,
      overflowStrategy: "FIT_WITHIN_LIMITS",
      colourToken: input.colourToken,
      ...(input.backgroundColourToken
        ? { backgroundColourToken: input.backgroundColourToken }
        : {}),
      measuredLines: measured.lines,
      measuredWidth: measured.width,
      measuredHeight: measured.height,
      overflow: false,
    },
  } satisfies EditableCreativeLayerV1;
}

export async function resolvePedestalTemplateLayout(input: {
  templateId?: string;
  templateVersion: number;
  format: OutputFormat;
  platform?: SocialProvider;
  copy: TemplateCopy;
  selectedAsset: PedestalAsset;
  logoAsset?: PedestalAsset;
  brand: PedestalBrandTokens;
  focalPoint?: { x: number; y: number };
  variant?: "WARM" | "NIGHT" | "TRANSPARENT_PRODUCT";
}): Promise<ResolvedCreativeLayoutV1> {
  const templateId = input.templateId ?? PEDESTAL_TEMPLATE_ID;
  if (input.templateVersion !== PEDESTAL_TEMPLATE_VERSION)
    throw new Error(
      `Unsupported pedestal template version ${input.templateVersion}.`,
    );
  const template = pilotTemplateDefinitions.find(
    (candidate) =>
      candidate.id === templateId &&
      candidate.version === input.templateVersion,
  );
  if (!template)
    throw new Error("The product-feature template definition is unavailable.");
  if (!template.supportedFormats.includes(input.format))
    throw new Error(`The pedestal pilot does not support ${input.format}.`);
  const configuredRegions = template.layout.textRegions?.find(
    (regions) => regions.format === input.format,
  ) ?? {
    format: input.format,
    headline: {
      x: 0.075,
      y: 0.555,
      width: 0.85,
      height: 0.15,
      minimumFontSize: 54,
      maximumFontSize: 76,
    },
    supportingText: {
      x: 0.075,
      y: 0.72,
      width: 0.85,
      height: 0.105,
      minimumFontSize: 26,
      maximumFontSize: 32,
    },
    cta: {
      x: 0.075,
      y: 0.865,
      width: 0.32,
      height: 0.06,
      minimumFontSize: 16,
      maximumFontSize: 22,
    },
  };
  const copyValidation = validateCopyForTemplate({
    template,
    copy: input.copy,
  });
  if (!copyValidation.success)
    throw new Error(
      `Copy does not fit the pedestal pilot: ${copyValidation.issues
        .map((issue) => issue.code)
        .join(", ")}.`,
    );
  const copy = copyValidation.copy;

  const { width, height } = outputDimensions[input.format];
  const px = (region: typeof configuredRegions.headline) => ({
    x: Math.round(region.x * width),
    y: Math.round(region.y * height),
    width: Math.round(region.width * width),
    height: Math.round(region.height * height),
  });
  const safe = Math.round(width * 0.075);
  const safeArea = {
    x: safe,
    y: safe,
    width: width - safe * 2,
    height: height - safe * 2,
  };
  const imageHeight = Math.round(height * 0.48);
  const focalPoint = input.focalPoint ?? { x: 0.5, y: 0.5 };
  const fontTokens = {
    heading: input.brand.headingFontToken ?? "system-arial",
    body: input.brand.bodyFontToken ?? "system-arial",
  };
  const colours = {
    "brand.primary": input.brand.primaryColour.toUpperCase(),
    "brand.accent": input.brand.accentColour.toUpperCase(),
    "brand.background": input.brand.backgroundColour.toUpperCase(),
    "brand.foreground": input.brand.foregroundColour.toUpperCase(),
    "fixed.white": "#FFFFFF",
  };
  const id = (role: string, key: string, occurrenceIndex = 0) =>
    stableLayerId({
      templateId: template.id,
      templateVersion: template.version,
      format: input.format,
      semanticRole: role,
      templateElementKey: key,
      occurrenceIndex,
    });
  const layers: EditableCreativeLayerV1[] = [
    {
      id: id("BACKGROUND", "canvasBackground"),
      semanticRole: "BACKGROUND",
      type: "SHAPE",
      name: "Background",
      geometry: geometry({ x: 0, y: 0, width, height }),
      zIndex: 0,
      visible: true,
      locked: true,
      constraints: constraints({ permanentlyLocked: true }),
      binding: { templateElementKey: "canvasBackground" },
      shape: {
        shapeType: "RECTANGLE",
        fillColourToken: "brand.background",
        opacity: 1,
        strokeWidth: 0,
        cornerRadius: 0,
        renderVariant: "SOLID",
      },
    },
    {
      id: id("PRODUCT_IMAGE", "primaryProduct"),
      semanticRole: "PRODUCT_IMAGE",
      type: "IMAGE",
      name: "Product image",
      geometry: geometry({
        x: safe,
        y: 0,
        width: width - safe * 2,
        height: imageHeight,
      }),
      zIndex: 1,
      visible: true,
      locked: false,
      constraints: constraints({
        movable: true,
        resizable: true,
        replaceable: true,
        safeBounds: {
          x: 0,
          y: 0,
          width,
          height: Math.round(height * 0.52),
        },
      }),
      binding: {
        templateElementKey: "primaryProduct",
        assetSlot: "primaryProduct",
      },
      image: {
        assetId: input.selectedAsset.id,
        semanticSlot: "primaryProduct",
        fit: "COVER",
        crop: fullCropForCover({
          sourceWidth: input.selectedAsset.width,
          sourceHeight: input.selectedAsset.height,
          targetWidth: width,
          targetHeight: imageHeight,
          focalPoint,
        }),
        focalPoint,
        clipShape: "RECTANGLE",
        opacity: 1,
        replacementPolicy: "APPROVED_OR_PENDING_DRAFT_ONLY",
      },
    },
    {
      id: id("SHAPE", "imageScrim"),
      semanticRole: "SHAPE",
      type: "SHAPE",
      name: "Image scrim",
      geometry: geometry({ x: 0, y: 0, width, height }),
      zIndex: 2,
      visible: true,
      locked: true,
      constraints: constraints({ permanentlyLocked: true }),
      binding: { templateElementKey: "imageScrim" },
      shape: {
        shapeType: "RECTANGLE",
        fillColourToken: "brand.background",
        opacity: 0.56,
        strokeWidth: 0,
        cornerRadius: 0,
        renderVariant: "SOLID",
      },
    },
    {
      id: id("DECORATION", "pedestalDecoration"),
      semanticRole: "DECORATION",
      type: "SHAPE",
      name: "Pedestal",
      geometry: geometry({ x: 0, y: 0, width, height }),
      zIndex: 3,
      visible: true,
      locked: true,
      constraints: constraints({ permanentlyLocked: true }),
      binding: { templateElementKey: "pedestalDecoration" },
      shape: {
        shapeType: "ELLIPSE",
        fillColourToken: "brand.accent",
        strokeColourToken: "brand.accent",
        opacity: 1,
        strokeWidth: 3,
        cornerRadius: 0,
        renderVariant: "PEDESTAL_DECORATION",
      },
    },
  ];
  layers.push(
    await measuredTextLayer({
      id: id("LOGO", "brandWordmark"),
      role: "LOGO",
      name: "Brand name",
      elementKey: "brandWordmark",
      value: input.brand.name.toUpperCase(),
      bounds: { x: safe, y: safe, width: Math.round(width * 0.55), height: 30 },
      fontToken: fontTokens.body,
      fontSize: 20,
      minimumFontSize: 20,
      weight: 700,
      lineHeight: 1.2,
      maximumLines: 1,
      alignment: "LEFT",
      verticalAlignment: "TOP",
      colourToken: "brand.foreground",
      editable: false,
    }),
    await measuredTextLayer({
      id: id("HEADLINE", "headline"),
      role: "HEADLINE",
      name: "Headline",
      elementKey: "headline",
      value: copy.headline,
      copyField: "headline",
      bounds: px(configuredRegions.headline),
      fontToken: fontTokens.heading,
      fontSize: configuredRegions.headline.maximumFontSize,
      minimumFontSize: configuredRegions.headline.minimumFontSize,
      weight: 700,
      lineHeight: 1.08,
      maximumLines: template.textConstraints.headlineMaxLines,
      alignment: "LEFT",
      verticalAlignment: "TOP",
      colourToken: "brand.foreground",
      editable: true,
    }),
    await measuredTextLayer({
      id: id("BODY_TEXT", "supportingText"),
      role: "BODY_TEXT",
      name: "Supporting text",
      elementKey: "supportingText",
      value: copy.supportingText ?? "",
      copyField: "supportingText",
      bounds: px(configuredRegions.supportingText),
      fontToken: fontTokens.body,
      fontSize: configuredRegions.supportingText.maximumFontSize,
      minimumFontSize: configuredRegions.supportingText.minimumFontSize,
      weight: 400,
      lineHeight: 1.35,
      maximumLines: template.textConstraints.supportingTextMaxLines,
      alignment: "LEFT",
      verticalAlignment: "TOP",
      colourToken: "brand.foreground",
      editable: true,
    }),
    await measuredTextLayer({
      id: id("CTA", "cta"),
      role: "CTA",
      name: "Call to action",
      elementKey: "cta",
      value: copy.cta ?? "",
      copyField: "cta",
      bounds: px(configuredRegions.cta),
      fontToken: fontTokens.body,
      fontSize: configuredRegions.cta.maximumFontSize,
      minimumFontSize: configuredRegions.cta.minimumFontSize,
      weight: 700,
      lineHeight: 1,
      maximumLines: 1,
      alignment: "CENTER",
      verticalAlignment: "CENTER",
      colourToken: "fixed.white",
      backgroundColourToken: "brand.primary",
      editable: true,
    }),
  );
  if (input.logoAsset)
    layers.push({
      id: id("LOGO", "logoAsset", 1),
      semanticRole: "LOGO",
      type: "IMAGE",
      name: "Logo",
      geometry: geometry({
        x: width - safe - Math.round(width * 0.15),
        y: safe,
        width: Math.round(width * 0.15),
        height: Math.round(height * 0.07),
      }),
      zIndex: 8,
      visible: true,
      locked: false,
      constraints: constraints({
        movable: true,
        resizable: true,
        replaceable: true,
        safeBounds: safeArea,
      }),
      binding: {
        templateElementKey: "logoAsset",
        assetSlot: "logo",
      },
      image: {
        assetId: input.logoAsset.id,
        semanticSlot: "logo",
        fit: "CONTAIN",
        crop: { x: 0, y: 0, width: 1, height: 1 },
        focalPoint: { x: 0.5, y: 0.5 },
        clipShape: "RECTANGLE",
        opacity: 1,
        replacementPolicy: "APPROVED_OR_PENDING_DRAFT_ONLY",
      },
    });

  return resolvedCreativeLayoutSchema.parse({
    schemaVersion: 1,
    template: {
      id: template.id,
      version: template.version,
      rendererKey: template.layout.rendererKey,
      variant: input.variant ?? "WARM",
    },
    format: {
      key: input.format,
      width,
      height,
      aspectRatio: formatAspectRatio(input.format),
      ...(input.platform ? { platform: input.platform } : {}),
    },
    brandTokens: {
      name: input.brand.name,
      colours,
      fonts: fontTokens,
    },
    layers,
    policy: { safeArea, snapThreshold: 8 },
    sourceAssetIds: [
      input.selectedAsset.id,
      ...(input.logoAsset ? [input.logoAsset.id] : []),
    ],
  });
}
