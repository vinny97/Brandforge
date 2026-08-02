import { z } from "zod";

import {
  editableCreativeDocumentSchema,
  editableCreativeLayerSchema,
  resolvedCreativeLayoutSchema,
  type AssetValidationRecord,
  type EditableCreativeDocumentV1,
  type EditableCreativeLayerV1,
} from "./contracts";

export const creativeEditSources = [
  "DIRECT_CANVAS",
  "DIRECT_CONTROL",
  "KEYBOARD",
  "SYSTEM",
] as const;

export const creativeEditErrorCodes = [
  "EDIT_LAYER_NOT_FOUND",
  "EDIT_OPERATION_NOT_ALLOWED",
  "EDIT_LAYER_LOCKED",
  "EDIT_PRECONDITION_FAILED",
  "EDIT_GEOMETRY_INVALID",
  "EDIT_OUTSIDE_SAFE_BOUNDS",
  "EDIT_FONT_NOT_ALLOWED",
  "EDIT_COLOUR_NOT_ALLOWED",
  "EDIT_ASSET_NOT_ELIGIBLE",
  "EDIT_TEXT_CANNOT_FIT",
] as const;

export type CreativeEditErrorCode = (typeof creativeEditErrorCodes)[number];

export class CreativeEditError extends Error {
  constructor(
    readonly code: CreativeEditErrorCode,
    message: string,
  ) {
    super(message);
  }
}

const finite = z.number().finite();
const pointSchema = z.object({ x: finite, y: finite }).strict();
const sizeSchema = z
  .object({ width: finite.positive(), height: finite.positive() })
  .strict();
const boundsSchema = pointSchema.extend(sizeSchema.shape).strict();
const cropSchema = z
  .object({
    x: finite.min(0).max(1),
    y: finite.min(0).max(1),
    width: finite.positive().max(1),
    height: finite.positive().max(1),
  })
  .strict()
  .superRefine((crop, context) => {
    if (crop.x + crop.width > 1 || crop.y + crop.height > 1)
      context.addIssue({
        code: "custom",
        message: "Crop must remain within the source image.",
      });
  });

const operationBase = {
  layerId: z.string().min(8).max(180),
  source: z.enum(creativeEditSources),
  clientOperationId: z.string().uuid(),
};

export const creativeEditOperationSchema = z.discriminatedUnion("type", [
  z
    .object({
      ...operationBase,
      type: z.literal("MOVE_LAYER"),
      previousValue: pointSchema,
      requestedValue: pointSchema,
    })
    .strict(),
  z
    .object({
      ...operationBase,
      type: z.literal("RESIZE_LAYER"),
      previousValue: boundsSchema,
      requestedValue: boundsSchema,
    })
    .strict(),
  z
    .object({
      ...operationBase,
      type: z.literal("ROTATE_LAYER"),
      previousValue: finite,
      requestedValue: finite.min(-360).max(360),
    })
    .strict(),
  z
    .object({
      ...operationBase,
      type: z.literal("UPDATE_TEXT"),
      previousValue: z.string().max(2_200),
      requestedValue: z.string().max(2_200),
    })
    .strict(),
  z
    .object({
      ...operationBase,
      type: z.literal("CHANGE_FONT"),
      previousValue: z.string().min(2).max(64),
      requestedValue: z.string().min(2).max(64),
    })
    .strict(),
  z
    .object({
      ...operationBase,
      type: z.literal("CHANGE_COLOUR"),
      target: z.enum(["TEXT", "BACKGROUND", "FILL", "STROKE"]),
      previousValue: z.string().min(2).max(64).nullable(),
      requestedValue: z.string().min(2).max(64),
    })
    .strict(),
  z
    .object({
      ...operationBase,
      type: z.literal("REPLACE_IMAGE"),
      previousValue: z.string().uuid(),
      requestedValue: z.string().uuid(),
    })
    .strict(),
  z
    .object({
      ...operationBase,
      type: z.literal("SET_CROP"),
      previousValue: cropSchema,
      requestedValue: cropSchema,
    })
    .strict(),
  z
    .object({
      ...operationBase,
      type: z.literal("CHANGE_Z_INDEX"),
      previousValue: z.number().int().min(0).max(1_000),
      requestedValue: z.number().int().min(0).max(1_000),
    })
    .strict(),
  z
    .object({
      ...operationBase,
      type: z.literal("SHOW_LAYER"),
      previousValue: z.literal(false),
      requestedValue: z.literal(true),
    })
    .strict(),
  z
    .object({
      ...operationBase,
      type: z.literal("HIDE_LAYER"),
      previousValue: z.literal(true),
      requestedValue: z.literal(false),
    })
    .strict(),
  z
    .object({
      ...operationBase,
      type: z.literal("LOCK_LAYER"),
      previousValue: z.literal(false),
      requestedValue: z.literal(true),
    })
    .strict(),
  z
    .object({
      ...operationBase,
      type: z.literal("UNLOCK_LAYER"),
      previousValue: z.literal(true),
      requestedValue: z.literal(false),
    })
    .strict(),
  z
    .object({
      ...operationBase,
      type: z.literal("RESET_LAYER"),
      previousValue: editableCreativeLayerSchema,
      requestedValue: z.enum(["GENERATED_DOCUMENT", "SAVED_VERSION"]),
    })
    .strict(),
  z
    .object({
      ...operationBase,
      source: z.literal("SYSTEM"),
      type: z.literal("RESTORE_LAYER"),
      previousValue: editableCreativeLayerSchema,
      requestedValue: editableCreativeLayerSchema,
    })
    .strict(),
  z
    .object({
      ...operationBase,
      source: z.literal("SYSTEM"),
      type: z.literal("RESTORE_DOCUMENT"),
      previousValue: resolvedCreativeLayoutSchema,
      requestedValue: resolvedCreativeLayoutSchema,
    })
    .strict(),
]);

export type CreativeEditOperation = z.infer<typeof creativeEditOperationSchema>;

export type TextFitResult = {
  lines: string[];
  overflow: boolean;
  fontSize: number;
  width: number;
  height: number;
};

export type CreativeEditContext = {
  textFit?: TextFitResult;
  eligibleAssets?: AssetValidationRecord[];
  resetDocument?: EditableCreativeDocumentV1;
};

function same(left: unknown, right: unknown) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function layerBounds(layer: EditableCreativeLayerV1) {
  return {
    x: layer.geometry.x,
    y: layer.geometry.y,
    width: layer.geometry.width,
    height: layer.geometry.height,
  };
}

function contained(
  inner: { x: number; y: number; width: number; height: number },
  outer: { x: number; y: number; width: number; height: number },
) {
  const tolerance = 0.001;
  return (
    inner.x >= outer.x - tolerance &&
    inner.y >= outer.y - tolerance &&
    inner.x + inner.width <= outer.x + outer.width + tolerance &&
    inner.y + inner.height <= outer.y + outer.height + tolerance
  );
}

function effectiveSafeBounds(
  document: EditableCreativeDocumentV1,
  layer: EditableCreativeLayerV1,
) {
  const explicit = layer.constraints.safeBounds;
  if (
    explicit &&
    (layer.constraints.movable || layer.constraints.resizable) &&
    document.template.rendererKey === "pedestal_product" &&
    layer.type === "TEXT"
  )
    return document.policy.safeArea;
  return (
    explicit ?? {
      x: 0,
      y: 0,
      width: document.format.width,
      height: document.format.height,
    }
  );
}

function assertGeometry(
  document: EditableCreativeDocumentV1,
  layer: EditableCreativeLayerV1,
  bounds: { x: number; y: number; width: number; height: number },
) {
  if (
    !Number.isFinite(bounds.x) ||
    !Number.isFinite(bounds.y) ||
    !Number.isFinite(bounds.width) ||
    !Number.isFinite(bounds.height) ||
    bounds.width <= 0 ||
    bounds.height <= 0
  )
    throw new CreativeEditError(
      "EDIT_GEOMETRY_INVALID",
      "This layer has invalid dimensions.",
    );
  const canvas = {
    x: 0,
    y: 0,
    width: document.format.width,
    height: document.format.height,
  };
  if (!contained(bounds, canvas))
    throw new CreativeEditError(
      "EDIT_GEOMETRY_INVALID",
      "Keep this layer inside the canvas.",
    );
  if (!contained(bounds, effectiveSafeBounds(document, layer)))
    throw new CreativeEditError(
      "EDIT_OUTSIDE_SAFE_BOUNDS",
      "Keep this layer inside its safe area.",
    );
  if (
    (layer.constraints.minWidth && bounds.width < layer.constraints.minWidth) ||
    (layer.constraints.minHeight &&
      bounds.height < layer.constraints.minHeight) ||
    (layer.constraints.maxWidth && bounds.width > layer.constraints.maxWidth) ||
    (layer.constraints.maxHeight && bounds.height > layer.constraints.maxHeight)
  )
    throw new CreativeEditError(
      "EDIT_GEOMETRY_INVALID",
      "This size is outside the allowed range.",
    );
}

function requireEditableLayer(
  document: EditableCreativeDocumentV1,
  operation: CreativeEditOperation,
) {
  const layer = document.layers.find(
    (candidate) => candidate.id === operation.layerId,
  );
  if (!layer)
    throw new CreativeEditError(
      "EDIT_LAYER_NOT_FOUND",
      "This layer is no longer available.",
    );
  return layer;
}

function assertUnlocked(layer: EditableCreativeLayerV1) {
  if (layer.locked)
    throw new CreativeEditError(
      "EDIT_LAYER_LOCKED",
      "Unlock this layer before changing it.",
    );
}

function applyTextFit(
  layer: Extract<EditableCreativeLayerV1, { type: "TEXT" }>,
  fit?: TextFitResult,
) {
  if (!fit || fit.overflow)
    throw new CreativeEditError(
      "EDIT_TEXT_CANNOT_FIT",
      "This text is too long for the layout.",
    );
  if (fit.fontSize < layer.text.minimumFontSize)
    throw new CreativeEditError(
      "EDIT_TEXT_CANNOT_FIT",
      "Shorten the text or choose another design.",
    );
  layer.text.fontSize = fit.fontSize;
  layer.text.measuredLines = [...fit.lines];
  layer.text.measuredWidth = fit.width;
  layer.text.measuredHeight = fit.height;
  layer.text.overflow = false;
}

export function applyCreativeEditOperation(
  input: EditableCreativeDocumentV1,
  rawOperation: CreativeEditOperation,
  context: CreativeEditContext = {},
) {
  const operation = creativeEditOperationSchema.parse(rawOperation);
  const document = structuredClone(editableCreativeDocumentSchema.parse(input));
  if (operation.type === "RESTORE_DOCUMENT") {
    const current = {
      schemaVersion: document.schemaVersion,
      template: document.template,
      format: document.format,
      brandTokens: document.brandTokens,
      layers: document.layers,
      policy: document.policy,
      sourceAssetIds: document.sourceAssetIds,
    };
    if (!same(operation.previousValue, current))
      throw new CreativeEditError(
        "EDIT_PRECONDITION_FAILED",
        "The design changed before this version could be restored.",
      );
    Object.assign(
      document,
      structuredClone(
        resolvedCreativeLayoutSchema.parse(operation.requestedValue),
      ),
    );
    return editableCreativeDocumentSchema.parse(document);
  }
  const layer = requireEditableLayer(document, operation);

  switch (operation.type) {
    case "MOVE_LAYER": {
      assertUnlocked(layer);
      if (!layer.constraints.movable)
        throw new CreativeEditError(
          "EDIT_OPERATION_NOT_ALLOWED",
          "This layer cannot be moved.",
        );
      if (
        !same(operation.previousValue, {
          x: layer.geometry.x,
          y: layer.geometry.y,
        })
      )
        throw new CreativeEditError(
          "EDIT_PRECONDITION_FAILED",
          "The layer changed before this move could be applied.",
        );
      const bounds = { ...layerBounds(layer), ...operation.requestedValue };
      assertGeometry(document, layer, bounds);
      Object.assign(layer.geometry, operation.requestedValue);
      break;
    }
    case "RESIZE_LAYER": {
      assertUnlocked(layer);
      if (!layer.constraints.resizable)
        throw new CreativeEditError(
          "EDIT_OPERATION_NOT_ALLOWED",
          "This layer cannot be resized.",
        );
      if (!same(operation.previousValue, layerBounds(layer)))
        throw new CreativeEditError(
          "EDIT_PRECONDITION_FAILED",
          "The layer changed before this resize could be applied.",
        );
      assertGeometry(document, layer, operation.requestedValue);
      if (
        layer.type === "IMAGE" &&
        Math.abs(
          operation.requestedValue.width / operation.requestedValue.height -
            layer.geometry.width / layer.geometry.height,
        ) > 0.01
      )
        throw new CreativeEditError(
          "EDIT_GEOMETRY_INVALID",
          "Images must keep their aspect ratio.",
        );
      Object.assign(layer.geometry, operation.requestedValue);
      break;
    }
    case "ROTATE_LAYER": {
      assertUnlocked(layer);
      if (!layer.constraints.rotatable)
        throw new CreativeEditError(
          "EDIT_OPERATION_NOT_ALLOWED",
          "Rotation is not available for this layer.",
        );
      if (operation.previousValue !== layer.geometry.rotation)
        throw new CreativeEditError(
          "EDIT_PRECONDITION_FAILED",
          "The layer changed before this rotation could be applied.",
        );
      layer.geometry.rotation = operation.requestedValue;
      break;
    }
    case "UPDATE_TEXT": {
      assertUnlocked(layer);
      if (layer.type !== "TEXT")
        throw new CreativeEditError(
          "EDIT_OPERATION_NOT_ALLOWED",
          "This is not a text layer.",
        );
      if (operation.previousValue !== layer.text.value)
        throw new CreativeEditError(
          "EDIT_PRECONDITION_FAILED",
          "The text changed before this update could be applied.",
        );
      layer.text.value = operation.requestedValue.trim();
      applyTextFit(layer, context.textFit);
      layer.visible = Boolean(layer.text.value);
      break;
    }
    case "CHANGE_FONT": {
      assertUnlocked(layer);
      if (layer.type !== "TEXT")
        throw new CreativeEditError(
          "EDIT_OPERATION_NOT_ALLOWED",
          "This is not a text layer.",
        );
      if (operation.previousValue !== layer.text.fontToken)
        throw new CreativeEditError(
          "EDIT_PRECONDITION_FAILED",
          "The font changed before this update could be applied.",
        );
      if (
        !layer.constraints.allowedFontTokens?.includes(operation.requestedValue)
      )
        throw new CreativeEditError(
          "EDIT_FONT_NOT_ALLOWED",
          "Choose an approved brand font.",
        );
      layer.text.fontToken = operation.requestedValue;
      applyTextFit(layer, context.textFit);
      break;
    }
    case "CHANGE_COLOUR": {
      assertUnlocked(layer);
      if (
        !layer.constraints.allowedColourTokens?.includes(
          operation.requestedValue,
        ) ||
        !(operation.requestedValue in document.brandTokens.colours)
      )
        throw new CreativeEditError(
          "EDIT_COLOUR_NOT_ALLOWED",
          "Choose a colour from this design’s approved palette.",
        );
      if (layer.type === "TEXT") {
        const current =
          operation.target === "BACKGROUND"
            ? (layer.text.backgroundColourToken ?? null)
            : layer.text.colourToken;
        if (current !== operation.previousValue)
          throw new CreativeEditError(
            "EDIT_PRECONDITION_FAILED",
            "The colour changed before this update could be applied.",
          );
        if (operation.target === "BACKGROUND")
          layer.text.backgroundColourToken = operation.requestedValue;
        else if (operation.target === "TEXT")
          layer.text.colourToken = operation.requestedValue;
        else
          throw new CreativeEditError(
            "EDIT_OPERATION_NOT_ALLOWED",
            "That colour control is not available for this layer.",
          );
      } else if (layer.type === "SHAPE") {
        const key =
          operation.target === "STROKE"
            ? "strokeColourToken"
            : "fillColourToken";
        if ((layer.shape[key] ?? null) !== operation.previousValue)
          throw new CreativeEditError(
            "EDIT_PRECONDITION_FAILED",
            "The colour changed before this update could be applied.",
          );
        layer.shape[key] = operation.requestedValue;
      } else {
        throw new CreativeEditError(
          "EDIT_OPERATION_NOT_ALLOWED",
          "This layer does not have an editable colour.",
        );
      }
      break;
    }
    case "REPLACE_IMAGE": {
      assertUnlocked(layer);
      if (layer.type !== "IMAGE" || !layer.constraints.replaceable)
        throw new CreativeEditError(
          "EDIT_OPERATION_NOT_ALLOWED",
          "This image cannot be replaced.",
        );
      if (operation.previousValue !== layer.image.assetId)
        throw new CreativeEditError(
          "EDIT_PRECONDITION_FAILED",
          "The image changed before this replacement could be applied.",
        );
      const asset = context.eligibleAssets?.find(
        (candidate) => candidate.id === operation.requestedValue,
      );
      if (
        !asset ||
        asset.workspaceId !== document.workspaceId ||
        asset.brandId !== document.brandId ||
        asset.approvalStatus !== "APPROVED" ||
        asset.eligibilityStatus !== "READY_TO_USE" ||
        asset.doNotUse
      )
        throw new CreativeEditError(
          "EDIT_ASSET_NOT_ELIGIBLE",
          "Choose an approved image from this brand.",
        );
      const previousAssetId = layer.image.assetId;
      layer.image.assetId = operation.requestedValue;
      layer.image.crop = { x: 0, y: 0, width: 1, height: 1 };
      layer.image.focalPoint = { x: 0.5, y: 0.5 };
      if (
        !document.layers.some(
          (candidate) =>
            candidate.type === "IMAGE" &&
            candidate.id !== layer.id &&
            candidate.image.assetId === previousAssetId,
        )
      )
        document.sourceAssetIds = document.sourceAssetIds.filter(
          (id) => id !== previousAssetId,
        );
      if (!document.sourceAssetIds.includes(operation.requestedValue))
        document.sourceAssetIds.push(operation.requestedValue);
      break;
    }
    case "SET_CROP": {
      assertUnlocked(layer);
      if (layer.type !== "IMAGE" || !layer.constraints.replaceable)
        throw new CreativeEditError(
          "EDIT_OPERATION_NOT_ALLOWED",
          "This image cannot be cropped.",
        );
      if (!same(operation.previousValue, layer.image.crop))
        throw new CreativeEditError(
          "EDIT_PRECONDITION_FAILED",
          "The crop changed before this update could be applied.",
        );
      layer.image.crop = operation.requestedValue;
      layer.image.focalPoint = {
        x: operation.requestedValue.x + operation.requestedValue.width / 2,
        y: operation.requestedValue.y + operation.requestedValue.height / 2,
      };
      break;
    }
    case "CHANGE_Z_INDEX": {
      assertUnlocked(layer);
      if (!layer.constraints.reorderable)
        throw new CreativeEditError(
          "EDIT_OPERATION_NOT_ALLOWED",
          "This layer’s order is protected.",
        );
      if (operation.previousValue !== layer.zIndex)
        throw new CreativeEditError(
          "EDIT_PRECONDITION_FAILED",
          "The layer order changed before this update could be applied.",
        );
      const displaced = document.layers.find(
        (candidate) => candidate.zIndex === operation.requestedValue,
      );
      if (
        displaced?.constraints.permanentlyLocked ||
        displaced?.semanticRole === "BACKGROUND"
      )
        throw new CreativeEditError(
          "EDIT_OPERATION_NOT_ALLOWED",
          "This protected layer order cannot be changed.",
        );
      if (displaced) displaced.zIndex = layer.zIndex;
      layer.zIndex = operation.requestedValue;
      break;
    }
    case "HIDE_LAYER": {
      if (!layer.constraints.hideable)
        throw new CreativeEditError(
          "EDIT_OPERATION_NOT_ALLOWED",
          "This layer must remain visible.",
        );
      if (layer.visible !== operation.previousValue)
        throw new CreativeEditError(
          "EDIT_PRECONDITION_FAILED",
          "The visibility changed before this update could be applied.",
        );
      layer.visible = false;
      break;
    }
    case "SHOW_LAYER": {
      if (!layer.constraints.hideable)
        throw new CreativeEditError(
          "EDIT_OPERATION_NOT_ALLOWED",
          "This layer’s visibility is protected.",
        );
      if (layer.visible !== operation.previousValue)
        throw new CreativeEditError(
          "EDIT_PRECONDITION_FAILED",
          "The visibility changed before this update could be applied.",
        );
      layer.visible = true;
      break;
    }
    case "LOCK_LAYER": {
      if (layer.constraints.permanentlyLocked || layer.locked)
        throw new CreativeEditError(
          "EDIT_OPERATION_NOT_ALLOWED",
          "This layer cannot be locked.",
        );
      layer.locked = true;
      break;
    }
    case "UNLOCK_LAYER": {
      if (layer.constraints.permanentlyLocked || !layer.locked)
        throw new CreativeEditError(
          "EDIT_OPERATION_NOT_ALLOWED",
          "This layer cannot be unlocked.",
        );
      layer.locked = false;
      break;
    }
    case "RESET_LAYER": {
      if (!same(operation.previousValue, layer))
        throw new CreativeEditError(
          "EDIT_PRECONDITION_FAILED",
          "The layer changed before it could be reset.",
        );
      const resetLayer = context.resetDocument?.layers.find(
        (candidate) => candidate.id === layer.id,
      );
      if (!resetLayer)
        throw new CreativeEditError(
          "EDIT_LAYER_NOT_FOUND",
          "The original layer is unavailable.",
        );
      const index = document.layers.findIndex(
        (candidate) => candidate.id === layer.id,
      );
      document.layers[index] = structuredClone(resetLayer);
      document.sourceAssetIds = [
        ...new Set(
          document.layers.flatMap((candidate) =>
            candidate.type === "IMAGE" ? [candidate.image.assetId] : [],
          ),
        ),
      ];
      break;
    }
    case "RESTORE_LAYER": {
      if (
        !same(operation.previousValue, layer) ||
        operation.requestedValue.id !== layer.id ||
        operation.requestedValue.type !== layer.type ||
        operation.requestedValue.semanticRole !== layer.semanticRole ||
        !same(operation.requestedValue.binding, layer.binding)
      )
        throw new CreativeEditError(
          "EDIT_PRECONDITION_FAILED",
          "The layer changed before history could be restored.",
        );
      const index = document.layers.findIndex(
        (candidate) => candidate.id === layer.id,
      );
      document.layers[index] = structuredClone(operation.requestedValue);
      document.sourceAssetIds = [
        ...new Set(
          document.layers.flatMap((candidate) =>
            candidate.type === "IMAGE" ? [candidate.image.assetId] : [],
          ),
        ),
      ];
      break;
    }
  }

  return editableCreativeDocumentSchema.parse(document);
}

export function applyCreativeEditBatch(input: {
  document: EditableCreativeDocumentV1;
  operations: CreativeEditOperation[];
  contexts?: CreativeEditContext[];
}) {
  return input.operations.reduce(
    (document, operation, index) =>
      applyCreativeEditOperation(document, operation, input.contexts?.[index]),
    input.document,
  );
}
