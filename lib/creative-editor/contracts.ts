import { z } from "zod";

import { outputFormats } from "@/lib/domain/types";
import { SOCIAL_PROVIDERS } from "@/lib/social/capability-types";

export const EDITABLE_DOCUMENT_SCHEMA_VERSION = 1 as const;
export const EDITABLE_DOCUMENT_MAX_BYTES = 256 * 1024;

export const editableSemanticRoles = [
  "BACKGROUND",
  "SHAPE",
  "IMAGE",
  "PRODUCT_IMAGE",
  "SCREENSHOT",
  "LOGO",
  "HEADLINE",
  "BODY_TEXT",
  "CTA",
  "BADGE",
  "DECORATION",
] as const;

const finiteNumber = z.number().finite();
const boundedCoordinate = finiteNumber.min(-10_000).max(20_000);
const boundedDimension = finiteNumber.positive().max(20_000);
const colourTokenId = z.string().regex(/^[a-z][a-z0-9.-]{1,63}$/);
const fontTokenId = z.string().regex(/^[a-z][a-z0-9.-]{1,63}$/);
const assetId = z.string().uuid();

export const boundsSchema = z
  .object({
    x: boundedCoordinate,
    y: boundedCoordinate,
    width: boundedDimension,
    height: boundedDimension,
  })
  .strict();

export const geometrySchema = boundsSchema
  .extend({
    rotation: finiteNumber.min(-360).max(360).default(0),
    scaleX: z.literal(1).default(1),
    scaleY: z.literal(1).default(1),
    origin: z.literal("TOP_LEFT").default("TOP_LEFT"),
    rotationOrigin: z.literal("CENTRE").default("CENTRE"),
  })
  .strict();

export const layerConstraintsSchema = z
  .object({
    movable: z.boolean(),
    resizable: z.boolean(),
    rotatable: z.boolean(),
    deletable: z.boolean(),
    hideable: z.boolean(),
    reorderable: z.boolean(),
    replaceable: z.boolean().default(false),
    permanentlyLocked: z.boolean(),
    required: z.boolean(),
    minWidth: boundedDimension.optional(),
    minHeight: boundedDimension.optional(),
    maxWidth: boundedDimension.optional(),
    maxHeight: boundedDimension.optional(),
    safeBounds: boundsSchema.optional(),
    allowedFontTokens: z.array(fontTokenId).max(16).optional(),
    allowedColourTokens: z.array(colourTokenId).max(32).optional(),
    forbiddenOverlapLayerIds: z.array(z.string().min(3).max(180)).max(32).optional(),
  })
  .strict();

const layerBindingSchema = z
  .object({
    templateElementKey: z.string().regex(/^[a-z][a-zA-Z0-9]{1,63}$/),
    copyField: z.enum(["headline", "supportingText", "cta"]).optional(),
    assetSlot: z.string().regex(/^[a-z][a-zA-Z0-9]{1,63}$/).optional(),
    brandToken: colourTokenId.optional(),
  })
  .strict();

const layerBaseShape = {
  id: z.string().min(8).max(180),
  semanticRole: z.enum(editableSemanticRoles),
  name: z.string().trim().min(1).max(80),
  geometry: geometrySchema,
  zIndex: z.number().int().min(0).max(1_000),
  visible: z.boolean(),
  locked: z.boolean(),
  constraints: layerConstraintsSchema,
  binding: layerBindingSchema,
};

export const textOverflowStrategies = [
  "FAIL",
  "FIT_WITHIN_LIMITS",
  "HIDE_OPTIONAL_LAYER",
  "SWITCH_TEMPLATE_VARIANT",
] as const;

export const textLayerSchema = z
  .object({
    ...layerBaseShape,
    type: z.literal("TEXT"),
    text: z
      .object({
        value: z.string().max(2_200),
        fontToken: fontTokenId,
        fontSize: finiteNumber.min(8).max(240),
        minimumFontSize: finiteNumber.min(8).max(240),
        weight: z.number().int().min(100).max(900),
        lineHeight: finiteNumber.min(0.5).max(3),
        letterSpacing: finiteNumber.min(-20).max(100),
        alignment: z.enum(["LEFT", "CENTER", "RIGHT"]),
        verticalAlignment: z.enum(["TOP", "CENTER", "BOTTOM"]),
        maximumLines: z.number().int().min(1).max(20),
        overflowStrategy: z.enum(textOverflowStrategies),
        colourToken: colourTokenId,
        backgroundColourToken: colourTokenId.optional(),
        measuredLines: z.array(z.string()).max(20),
        measuredWidth: finiteNumber.min(0).max(20_000),
        measuredHeight: finiteNumber.min(0).max(20_000),
        overflow: z.boolean(),
      })
      .strict(),
  })
  .strict();

const normalizedPointSchema = z
  .object({ x: finiteNumber.min(0).max(1), y: finiteNumber.min(0).max(1) })
  .strict();

const normalizedCropSchema = normalizedPointSchema
  .extend({
    width: finiteNumber.positive().max(1),
    height: finiteNumber.positive().max(1),
  })
  .strict()
  .superRefine((crop, context) => {
    if (crop.x + crop.width > 1 || crop.y + crop.height > 1)
      context.addIssue({
        code: "custom",
        message: "Crop coordinates must remain inside the normalized source image.",
      });
  });

export const imageLayerSchema = z
  .object({
    ...layerBaseShape,
    type: z.literal("IMAGE"),
    image: z
      .object({
        assetId,
        semanticSlot: z.string().regex(/^[a-z][a-zA-Z0-9]{1,63}$/),
        fit: z.enum(["COVER", "CONTAIN"]),
        crop: normalizedCropSchema,
        focalPoint: normalizedPointSchema,
        clipShape: z.enum(["RECTANGLE", "ROUNDED_RECTANGLE", "ELLIPSE"]),
        opacity: finiteNumber.min(0).max(1),
        replacementPolicy: z.enum([
          "APPROVED_ASSETS_ONLY",
          "APPROVED_OR_PENDING_DRAFT_ONLY",
          "NOT_REPLACEABLE",
        ]),
      })
      .strict(),
  })
  .strict();

export const shapeLayerSchema = z
  .object({
    ...layerBaseShape,
    type: z.literal("SHAPE"),
    shape: z
      .object({
        shapeType: z.enum(["RECTANGLE", "ELLIPSE", "LINE"]),
        fillColourToken: colourTokenId.optional(),
        strokeColourToken: colourTokenId.optional(),
        strokeWidth: finiteNumber.min(0).max(100).default(0),
        opacity: finiteNumber.min(0).max(1),
        cornerRadius: finiteNumber.min(0).max(1_000).default(0),
        renderVariant: z.enum(["SOLID", "PEDESTAL_DECORATION"]).default("SOLID"),
      })
      .strict(),
  })
  .strict();

export const groupLayerSchema = z
  .object({
    ...layerBaseShape,
    type: z.literal("GROUP"),
    group: z
      .object({
        childLayerIds: z.array(z.string().min(8).max(180)).min(1).max(32),
      })
      .strict(),
  })
  .strict();

export const editableCreativeLayerSchema = z.discriminatedUnion("type", [
  textLayerSchema,
  imageLayerSchema,
  shapeLayerSchema,
  groupLayerSchema,
]);

export type EditableCreativeLayerV1 = z.infer<
  typeof editableCreativeLayerSchema
>;
export type TextCreativeLayerV1 = z.infer<typeof textLayerSchema>;
export type ImageCreativeLayerV1 = z.infer<typeof imageLayerSchema>;
export type ShapeCreativeLayerV1 = z.infer<typeof shapeLayerSchema>;

export const resolvedBrandTokensSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    colours: z.record(colourTokenId, z.string().regex(/^#[0-9A-F]{6}$/)),
    fonts: z.record(fontTokenId, fontTokenId),
  })
  .strict();

const formatSchema = z
  .object({
    key: z.enum(outputFormats),
    width: z.number().int().positive().max(4_000),
    height: z.number().int().positive().max(4_000),
    aspectRatio: z.string().regex(/^\d+:\d+$/),
    platform: z.enum(SOCIAL_PROVIDERS).optional(),
  })
  .strict();

const visualPolicySchema = z
  .object({
    safeArea: boundsSchema,
    snapThreshold: finiteNumber.min(0).max(100),
  })
  .strict();

export const resolvedCreativeLayoutSchema = z
  .object({
    schemaVersion: z.literal(EDITABLE_DOCUMENT_SCHEMA_VERSION),
    template: z
      .object({
        id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
        version: z.number().int().positive(),
        rendererKey: z.string().regex(/^[a-z0-9_]+$/),
        variant: z.enum(["WARM", "NIGHT", "TRANSPARENT_PRODUCT"]),
      })
      .strict(),
    format: formatSchema,
    brandTokens: resolvedBrandTokensSchema,
    layers: z.array(editableCreativeLayerSchema).min(1).max(100),
    policy: visualPolicySchema,
    sourceAssetIds: z.array(assetId).max(20),
  })
  .strict();

export type ResolvedCreativeLayoutV1 = z.infer<
  typeof resolvedCreativeLayoutSchema
>;

export const editableCreativeDocumentSchema = z
  .object({
    schemaVersion: z.literal(EDITABLE_DOCUMENT_SCHEMA_VERSION),
    id: z.string().uuid(),
    revision: z.number().int().nonnegative(),
    status: z.enum(["WORKING", "SAVED", "SUPERSEDED"]),
    workspaceId: z.string().uuid(),
    brandId: z.string().uuid(),
    projectId: z.string().uuid(),
    baseCreativeVersionId: z.string().uuid(),
    savedCreativeVersionId: z.string().uuid().optional(),
    generatedDocumentId: z.string().uuid(),
    parentDocumentId: z.string().uuid().optional(),
    template: resolvedCreativeLayoutSchema.shape.template,
    rendererVersion: z.literal("sharp-svg-v2"),
    format: formatSchema,
    brandTokens: resolvedBrandTokensSchema,
    layers: z.array(editableCreativeLayerSchema).min(1).max(100),
    policy: visualPolicySchema,
    sourceAssetIds: z.array(assetId).max(20),
    createdBy: z.string().uuid(),
    updatedBy: z.string().uuid().optional(),
    createdAt: z.string().datetime(),
    updatedAt: z.string().datetime(),
  })
  .strict();

export type EditableCreativeDocumentV1 = z.infer<
  typeof editableCreativeDocumentSchema
>;

export type AssetValidationRecord = {
  id: string;
  workspaceId: string;
  brandId: string;
  approvalStatus: "PENDING" | "APPROVED" | "REJECTED" | "ARCHIVED";
  eligibilityStatus: "READY_TO_USE" | "NEEDS_REVIEW" | "UNSUITABLE";
  doNotUse: boolean;
};
