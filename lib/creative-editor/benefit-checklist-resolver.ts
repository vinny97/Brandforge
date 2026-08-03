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

export const BENEFIT_CHECKLIST_TEMPLATE_ID = "benefit-checklist-pilot";
export const BENEFIT_CHECKLIST_TEMPLATE_VERSION = 1;

type BrandTokens = {
  name: string;
  primaryColour: string;
  accentColour: string;
  backgroundColour: string;
  foregroundColour: string;
  headingFontToken?: string;
  bodyFontToken?: string;
};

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

function constraints(input: {
  locked?: boolean;
  movable?: boolean;
  resizable?: boolean;
  safeBounds?: { x: number; y: number; width: number; height: number };
  allowedFontTokens?: string[];
  allowedColourTokens?: string[];
}) {
  const locked = input.locked ?? false;
  return {
    movable: !locked && (input.movable ?? true),
    resizable: !locked && (input.resizable ?? true),
    rotatable: false,
    deletable: false,
    hideable: !locked,
    reorderable: false,
    replaceable: false,
    permanentlyLocked: locked,
    required: true,
    ...(input.safeBounds ? { safeBounds: input.safeBounds } : {}),
    ...(input.allowedFontTokens
      ? { allowedFontTokens: input.allowedFontTokens }
      : {}),
    ...(input.allowedColourTokens
      ? { allowedColourTokens: input.allowedColourTokens }
      : {}),
  };
}

async function textLayer(input: {
  id: string;
  role: "LOGO" | "HEADLINE" | "BODY_TEXT" | "CTA";
  name: string;
  key: string;
  value: string;
  copyField?: "headline" | "supportingText" | "cta";
  bounds: { x: number; y: number; width: number; height: number };
  fontToken: string;
  fontSize: number;
  minimumFontSize: number;
  weight: number;
  maximumLines: number;
  alignment: "LEFT" | "CENTER";
  colourToken: string;
  backgroundColourToken?: string;
  zIndex: number;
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
        ? Math.round(input.bounds.width * 0.8)
        : input.bounds.width,
    maximumHeight: input.bounds.height,
    maximumLines: input.maximumLines,
    minimumFontSize: input.minimumFontSize,
    maximumFontSize: input.fontSize,
    lineHeight: input.role === "BODY_TEXT" ? 1.28 : 1.08,
    overflowStrategy: "FIT_WITHIN_LIMITS",
  });
  if (measured.overflow)
    throw new Error(`${input.name} does not fit the benefit checklist bounds.`);
  return {
    id: input.id,
    semanticRole: input.role,
    type: "TEXT",
    name: input.name,
    geometry: geometry(input.bounds),
    zIndex: input.zIndex,
    visible: Boolean(input.value),
    locked: false,
    constraints: constraints({
      safeBounds: input.bounds,
      allowedFontTokens: [input.fontToken],
      allowedColourTokens: [
        input.colourToken,
        ...(input.backgroundColourToken ? [input.backgroundColourToken] : []),
      ],
    }),
    binding: {
      templateElementKey: input.key,
      ...(input.copyField ? { copyField: input.copyField } : {}),
    },
    text: {
      value: input.value,
      fontToken: input.fontToken,
      fontSize: measured.fontSize,
      minimumFontSize: input.minimumFontSize,
      weight: input.weight,
      lineHeight: input.role === "BODY_TEXT" ? 1.28 : 1.08,
      letterSpacing: 0,
      alignment: input.alignment,
      verticalAlignment: input.role === "CTA" ? "CENTER" : "TOP",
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

function formatAspectRatio(format: OutputFormat) {
  if (format === "INSTAGRAM_SQUARE") return "1:1";
  if (format === "INSTAGRAM_PORTRAIT") return "4:5";
  throw new Error(`The benefit checklist pilot does not support ${format}.`);
}

function proofPoints(copy: TemplateCopy) {
  const values = (
    copy.supportingText ?? "Clear proof points that make the choice easy"
  )
    .split(/\n|•|;+/)
    .map((value) => value.trim())
    .filter(Boolean)
    .slice(0, 3);
  while (values.length < 3)
    values.push(values[0] ?? "A clear benefit your customer can understand");
  return values;
}

export async function resolveBenefitChecklistTemplateLayout(input: {
  templateId?: string;
  templateVersion: number;
  format: OutputFormat;
  platform?: SocialProvider;
  copy: TemplateCopy;
  brand: BrandTokens;
}): Promise<ResolvedCreativeLayoutV1> {
  const templateId = input.templateId ?? BENEFIT_CHECKLIST_TEMPLATE_ID;
  if (input.templateVersion !== BENEFIT_CHECKLIST_TEMPLATE_VERSION)
    throw new Error("Unsupported benefit checklist template version.");
  const template = pilotTemplateDefinitions.find(
    (candidate) =>
      candidate.id === templateId &&
      candidate.version === input.templateVersion,
  );
  if (!template || !template.supportedFormats.includes(input.format))
    throw new Error(
      "The benefit checklist definition is unavailable for this format.",
    );
  const checked = validateCopyForTemplate({ template, copy: input.copy });
  if (!checked.success)
    throw new Error(
      `Copy does not fit the benefit checklist: ${checked.issues.map((issue) => issue.code).join(", ")}.`,
    );
  const { width, height } = outputDimensions[input.format];
  const safe = Math.round(width * 0.075);
  const safeArea = {
    x: safe,
    y: safe,
    width: width - safe * 2,
    height: height - safe * 2,
  };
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
  const points = proofPoints(checked.copy);
  const pointHeight = Math.round(height * 0.09);
  const pointsY = Math.round(height * 0.45);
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
      constraints: constraints({ locked: true }),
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
      id: id("DECORATION", "accentBand"),
      semanticRole: "DECORATION",
      type: "SHAPE",
      name: "Accent band",
      geometry: geometry({
        x: 0,
        y: 0,
        width,
        height: Math.round(height * 0.12),
      }),
      zIndex: 1,
      visible: true,
      locked: true,
      constraints: constraints({ locked: true }),
      binding: { templateElementKey: "accentBand" },
      shape: {
        shapeType: "RECTANGLE",
        fillColourToken: "brand.primary",
        opacity: 1,
        strokeWidth: 0,
        cornerRadius: 0,
        renderVariant: "SOLID",
      },
    },
  ];
  layers.push(
    await textLayer({
      id: id("LOGO", "brandName"),
      role: "LOGO",
      name: "Brand name",
      key: "brandName",
      value: input.brand.name.toUpperCase(),
      bounds: {
        x: safe,
        y: safe,
        width: width - safe * 2,
        height: 28,
      },
      fontToken: fontTokens.body,
      fontSize: 19,
      minimumFontSize: 16,
      weight: 700,
      maximumLines: 1,
      alignment: "LEFT",
      colourToken: "fixed.white",
      zIndex: 2,
    }),
    await textLayer({
      id: id("HEADLINE", "headline"),
      role: "HEADLINE",
      name: "Headline",
      key: "headline",
      value: checked.copy.headline,
      copyField: "headline",
      bounds: {
        x: safe,
        y: Math.round(height * 0.19),
        width: width - safe * 2,
        height: Math.round(height * 0.2),
      },
      fontToken: fontTokens.heading,
      fontSize: Math.round(width * 0.067),
      minimumFontSize: 34,
      weight: 700,
      maximumLines: 3,
      alignment: "LEFT",
      colourToken: "brand.foreground",
      zIndex: 3,
    }),
  );
  for (const [index, value] of points.entries()) {
    const y = pointsY + index * Math.round(pointHeight * 1.18);
    layers.push({
      id: id("DECORATION", `proofMarker${index}`),
      semanticRole: "DECORATION",
      type: "SHAPE",
      name: `Proof marker ${index + 1}`,
      geometry: geometry({ x: safe, y: y + 8, width: 28, height: 28 }),
      zIndex: 4 + index * 2,
      visible: true,
      locked: true,
      constraints: constraints({ locked: true }),
      binding: { templateElementKey: `proofMarker${index}` },
      shape: {
        shapeType: "ELLIPSE",
        fillColourToken: "brand.accent",
        opacity: 1,
        strokeWidth: 0,
        cornerRadius: 0,
        renderVariant: "SOLID",
      },
    });
    layers.push(
      await textLayer({
        id: id("BODY_TEXT", `proofPoint${index}`),
        role: "BODY_TEXT",
        name: `Proof point ${index + 1}`,
        key: `proofPoint${index}`,
        value,
        bounds: {
          x: safe + 46,
          y,
          width: width - safe * 2 - 46,
          height: pointHeight,
        },
        fontToken: fontTokens.body,
        fontSize: Math.round(width * 0.031),
        minimumFontSize: 18,
        weight: 400,
        maximumLines: 2,
        alignment: "LEFT",
        colourToken: "brand.foreground",
        zIndex: 5 + index * 2,
      }),
    );
  }
  layers.push(
    await textLayer({
      id: id("CTA", "cta"),
      role: "CTA",
      name: "Call to action",
      key: "cta",
      value: checked.copy.cta ?? "Learn more",
      copyField: "cta",
      bounds: {
        x: safe,
        y: height - safe - Math.round(height * 0.065),
        width: Math.round(width * 0.34),
        height: Math.round(height * 0.065),
      },
      fontToken: fontTokens.body,
      fontSize: 20,
      minimumFontSize: 15,
      weight: 700,
      maximumLines: 1,
      alignment: "CENTER",
      colourToken: "fixed.white",
      backgroundColourToken: "brand.primary",
      zIndex: 12,
    }),
  );
  return resolvedCreativeLayoutSchema.parse({
    schemaVersion: 1,
    template: {
      id: template.id,
      version: template.version,
      rendererKey: template.layout.rendererKey,
      variant: "WARM",
    },
    format: {
      key: input.format,
      width,
      height,
      aspectRatio: formatAspectRatio(input.format),
      ...(input.platform ? { platform: input.platform } : {}),
    },
    brandTokens: { name: input.brand.name, colours, fonts: fontTokens },
    layers,
    policy: { safeArea, snapThreshold: 8 },
    sourceAssetIds: [],
  });
}
