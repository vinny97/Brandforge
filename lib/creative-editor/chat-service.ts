import "server-only";

import { randomUUID } from "node:crypto";

import {
  creativeEditPlanSchema,
  type CreativeChatOperation,
  type CreativeEditorChatContext,
  type CreativeEditorConversationTurn,
  type CreativeEditPlan,
} from "./chat-contracts";
import { resolveLocalCreativeEditorCommand } from "./chat-local";
import {
  createCreativeEditorChatProvider,
  type CreativeEditorChatProvider,
} from "./chat-provider";
import type {
  AssetValidationRecord,
  EditableCreativeDocumentV1,
  EditableCreativeLayerV1,
} from "./contracts";
import { fontTokenRegistry, requireFontToken } from "./font-registry";
import {
  applyCreativeEditOperation,
  CreativeEditError,
  type CreativeEditContext,
  type CreativeEditOperation,
  type TextFitResult,
} from "./operations";
import { fitMeasuredText } from "./text-measurement";

export const CREATIVE_EDITOR_CHAT_ALLOWED_OPERATIONS = [
  "UPDATE_TEXT",
  "REWRITE_TEXT",
  "MOVE_LAYER",
  "ALIGN_LAYER",
  "RESIZE_LAYER",
  "SET_LAYER_BOUNDS",
  "CHANGE_FONT_TOKEN",
  "CHANGE_COLOUR_TOKEN",
  "REPLACE_IMAGE",
  "SET_CROP",
  "CHANGE_Z_INDEX",
  "SHOW_LAYER",
  "HIDE_LAYER",
  "RESET_LAYER",
  "RESET_DOCUMENT",
  "UPDATE_CAPTION",
] as const;

export class CreativeEditorChatError extends Error {
  constructor(
    readonly code:
      | "EDIT_LAYER_NOT_FOUND"
      | "EDIT_OPERATION_NOT_ALLOWED"
      | "EDIT_LAYER_LOCKED"
      | "EDIT_GEOMETRY_INVALID"
      | "EDIT_OUTSIDE_SAFE_BOUNDS"
      | "EDIT_FONT_NOT_ALLOWED"
      | "EDIT_COLOUR_NOT_ALLOWED"
      | "EDIT_ASSET_NOT_ELIGIBLE"
      | "EDIT_TEXT_CANNOT_FIT"
      | "EDIT_REQUIRES_CONFIRMATION"
      | "EDIT_UNSUPPORTED_REQUEST",
    message: string,
  ) {
    super(message);
  }
}

export type CreativeEditorChatResult = {
  plan: Omit<CreativeEditPlan, "operations"> & {
    operations: CreativeEditOperation[];
  };
  contexts: CreativeEditContext[];
  localAction?: "UNDO" | "REDO";
};

type CandidateAsset = AssetValidationRecord & {
  label: string;
  source: string;
};

function visualDocument(document: EditableCreativeDocumentV1) {
  return {
    schemaVersion: document.schemaVersion,
    template: document.template,
    format: document.format,
    brandTokens: document.brandTokens,
    layers: document.layers,
    policy: document.policy,
    sourceAssetIds: document.sourceAssetIds,
  };
}

function allowedOperations(layer: EditableCreativeLayerV1) {
  if (layer.locked) return ["RESET_LAYER"];
  return [
    ...(layer.type === "TEXT" ? ["UPDATE_TEXT", "REWRITE_TEXT"] : []),
    ...(layer.constraints.movable ? ["MOVE_LAYER", "ALIGN_LAYER"] : []),
    ...(layer.constraints.resizable
      ? ["RESIZE_LAYER", "SET_LAYER_BOUNDS"]
      : []),
    ...(layer.type === "TEXT" && layer.constraints.allowedFontTokens?.length
      ? ["CHANGE_FONT_TOKEN"]
      : []),
    ...(layer.constraints.allowedColourTokens?.length
      ? ["CHANGE_COLOUR_TOKEN"]
      : []),
    ...(layer.type === "IMAGE" && layer.constraints.replaceable
      ? ["REPLACE_IMAGE", "SET_CROP"]
      : []),
    ...(layer.constraints.reorderable ? ["CHANGE_Z_INDEX"] : []),
    ...(layer.constraints.hideable ? ["SHOW_LAYER", "HIDE_LAYER"] : []),
    "RESET_LAYER",
  ];
}

export function buildCreativeEditorChatContext(input: {
  document: EditableCreativeDocumentV1;
  selectedLayerId: string | null;
  assets: CandidateAsset[];
  conversation: CreativeEditorConversationTurn[];
}): CreativeEditorChatContext {
  return {
    selectedLayerId: input.selectedLayerId,
    layers: input.document.layers.map((layer) => ({
      id: layer.id,
      name: layer.name,
      semanticRole: layer.semanticRole,
      type: layer.type,
      visible: layer.visible,
      locked: layer.locked,
      geometry: {
        x: layer.geometry.x,
        y: layer.geometry.y,
        width: layer.geometry.width,
        height: layer.geometry.height,
      },
      ...(layer.type === "TEXT" ? { text: layer.text.value } : {}),
      ...(layer.type === "IMAGE" ? { assetId: layer.image.assetId } : {}),
      allowedOperations: allowedOperations(layer),
      allowedFontTokens: layer.constraints.allowedFontTokens ?? [],
      allowedColourTokens: layer.constraints.allowedColourTokens ?? [],
    })),
    format: {
      width: input.document.format.width,
      height: input.document.format.height,
    },
    safeArea: input.document.policy.safeArea,
    colourTokens: Object.entries(input.document.brandTokens.colours).map(
      ([token, value]) => ({ token, value }),
    ),
    fontTokens: [...fontTokenRegistry.values()]
      .filter((font) => font.editorEligible && font.status === "ACTIVE")
      .map((font) => font.id),
    approvedAssets: input.assets.map((asset) => ({
      id: asset.id,
      label: asset.label,
      source: asset.source,
    })),
    conversation: input.conversation.slice(-8),
  };
}

function requireLayer(document: EditableCreativeDocumentV1, layerId: string) {
  const layer = document.layers.find((candidate) => candidate.id === layerId);
  if (!layer)
    throw new CreativeEditorChatError(
      "EDIT_LAYER_NOT_FOUND",
      "That layer is no longer available.",
    );
  return layer;
}

async function textFit(
  layer: Extract<EditableCreativeLayerV1, { type: "TEXT" }>,
  value: string,
  fontToken = layer.text.fontToken,
): Promise<TextFitResult> {
  const font = requireFontToken(fontToken, {
    editor: true,
    weight: layer.text.weight,
  });
  const fit = await fitMeasuredText({
    value,
    font: font.serverFontIdentifier,
    weight: layer.text.weight,
    letterSpacing: layer.text.letterSpacing,
    maximumWidth:
      layer.semanticRole === "CTA"
        ? Math.round(layer.geometry.width * 0.82)
        : layer.geometry.width,
    maximumHeight: layer.geometry.height,
    maximumLines: layer.text.maximumLines,
    minimumFontSize: layer.text.minimumFontSize,
    maximumFontSize: layer.text.fontSize,
    lineHeight: layer.text.lineHeight,
    overflowStrategy:
      layer.text.overflowStrategy === "FIT_WITHIN_LIMITS"
        ? "FIT_WITHIN_LIMITS"
        : "FAIL",
  });
  return {
    lines: fit.lines,
    overflow: fit.overflow,
    fontSize: fit.fontSize,
    width: fit.width,
    height: fit.height,
  };
}

function assertRewriteSafety(previous: string, requested: string) {
  const risky =
    /(?:[$£€]\s?\d|\d+\s?%|\b(?:limited time|hurry|ends today|best[- ]selling|thousands of|rated \d)\b)/gi;
  const introduced = requested.match(risky) ?? [];
  if (
    introduced.some(
      (value) => !previous.toLowerCase().includes(value.toLowerCase()),
    )
  )
    throw new CreativeEditorChatError(
      "EDIT_UNSUPPORTED_REQUEST",
      "The rewrite introduced an unsupported offer or claim.",
    );
}

function colourBefore(
  layer: EditableCreativeLayerV1,
  target: "TEXT" | "BACKGROUND" | "FILL" | "STROKE",
) {
  if (layer.type === "TEXT")
    return target === "BACKGROUND"
      ? (layer.text.backgroundColourToken ?? null)
      : layer.text.colourToken;
  if (layer.type === "SHAPE")
    return target === "STROKE"
      ? (layer.shape.strokeColourToken ?? null)
      : (layer.shape.fillColourToken ?? null);
  return null;
}

export async function compileCreativeEditPlan(input: {
  plan: CreativeEditPlan;
  document: EditableCreativeDocumentV1;
  generatedDocument: EditableCreativeDocumentV1;
  savedDocument: EditableCreativeDocumentV1;
  assets: CandidateAsset[];
  confirmed: boolean;
}): Promise<CreativeEditorChatResult> {
  const parsed = creativeEditPlanSchema.parse(input.plan);
  if (parsed.requiresConfirmation && !input.confirmed)
    return {
      plan: { ...parsed, operations: [] },
      contexts: [],
    };
  if (parsed.intent !== "STRUCTURED_EDIT")
    return {
      plan: {
        ...parsed,
        operations: [],
        responseMessage:
          parsed.intent === "CAPTION_ONLY"
            ? "Caption editing is outside this canvas. No design changes were applied."
            : parsed.responseMessage,
      },
      contexts: [],
    };

  let current = input.document;
  const operations: CreativeEditOperation[] = [];
  const contexts: CreativeEditContext[] = [];
  const apply = (
    operation: CreativeEditOperation,
    context: CreativeEditContext = {},
  ) => {
    const next = applyCreativeEditOperation(current, operation, context);
    if (JSON.stringify(next) === JSON.stringify(current))
      throw new CreativeEditorChatError(
        "EDIT_OPERATION_NOT_ALLOWED",
        "That layer already has the requested setting.",
      );
    current = next;
    operations.push(operation);
    contexts.push(context);
  };
  for (const directive of parsed.operations)
    await compileDirective({
      directive,
      current: () => current,
      generatedDocument: input.generatedDocument,
      savedDocument: input.savedDocument,
      assets: input.assets,
      apply,
    });
  return {
    plan: { ...parsed, operations },
    contexts,
  };
}

async function compileDirective(input: {
  directive: CreativeChatOperation;
  current: () => EditableCreativeDocumentV1;
  generatedDocument: EditableCreativeDocumentV1;
  savedDocument: EditableCreativeDocumentV1;
  assets: CandidateAsset[];
  apply: (
    operation: CreativeEditOperation,
    context?: CreativeEditContext,
  ) => void;
}) {
  const id = () => randomUUID();
  const resetDocument =
    "source" in input.directive &&
    input.directive.source === "GENERATED_DOCUMENT"
      ? input.generatedDocument
      : input.savedDocument;
  if (input.directive.type === "RESET_DOCUMENT") {
    const current = input.current();
    input.apply({
      type: "RESTORE_DOCUMENT",
      layerId: current.id,
      previousValue: visualDocument(current),
      requestedValue: visualDocument(resetDocument),
      source: "SYSTEM",
      clientOperationId: id(),
    });
    return;
  }
  if (input.directive.type === "UPDATE_CAPTION")
    throw new CreativeEditorChatError(
      "EDIT_UNSUPPORTED_REQUEST",
      "Caption editing is outside this canvas.",
    );
  const layer = requireLayer(input.current(), input.directive.layerId);
  switch (input.directive.type) {
    case "UPDATE_TEXT":
    case "REWRITE_TEXT": {
      if (layer.type !== "TEXT")
        throw new CreativeEditorChatError(
          "EDIT_OPERATION_NOT_ALLOWED",
          "That layer does not contain editable text.",
        );
      if (input.directive.type === "REWRITE_TEXT")
        assertRewriteSafety(layer.text.value, input.directive.value);
      input.apply(
        {
          type: "UPDATE_TEXT",
          layerId: layer.id,
          previousValue: layer.text.value,
          requestedValue: input.directive.value,
          source: "SYSTEM",
          clientOperationId: id(),
        },
        { textFit: await textFit(layer, input.directive.value) },
      );
      return;
    }
    case "MOVE_LAYER":
      input.apply({
        type: "MOVE_LAYER",
        layerId: layer.id,
        previousValue: { x: layer.geometry.x, y: layer.geometry.y },
        requestedValue: input.directive.position,
        source: "SYSTEM",
        clientOperationId: id(),
      });
      return;
    case "ALIGN_LAYER": {
      const area = input.current().policy.safeArea;
      const x =
        input.directive.alignment === "LEFT"
          ? area.x
          : input.directive.alignment === "RIGHT"
            ? area.x + area.width - layer.geometry.width
            : input.directive.alignment === "CENTRE"
              ? area.x + (area.width - layer.geometry.width) / 2
              : layer.geometry.x;
      const y =
        input.directive.alignment === "TOP"
          ? area.y
          : input.directive.alignment === "BOTTOM"
            ? area.y + area.height - layer.geometry.height
            : input.directive.alignment === "MIDDLE"
              ? area.y + (area.height - layer.geometry.height) / 2
              : layer.geometry.y;
      input.apply({
        type: "MOVE_LAYER",
        layerId: layer.id,
        previousValue: { x: layer.geometry.x, y: layer.geometry.y },
        requestedValue: { x, y },
        source: "SYSTEM",
        clientOperationId: id(),
      });
      return;
    }
    case "RESIZE_LAYER": {
      const width = layer.geometry.width * input.directive.scale;
      const height = layer.geometry.height * input.directive.scale;
      input.apply({
        type: "RESIZE_LAYER",
        layerId: layer.id,
        previousValue: {
          x: layer.geometry.x,
          y: layer.geometry.y,
          width: layer.geometry.width,
          height: layer.geometry.height,
        },
        requestedValue: {
          x: layer.geometry.x + (layer.geometry.width - width) / 2,
          y: layer.geometry.y + (layer.geometry.height - height) / 2,
          width,
          height,
        },
        source: "SYSTEM",
        clientOperationId: id(),
      });
      return;
    }
    case "SET_LAYER_BOUNDS": {
      if (
        input.directive.bounds.x !== layer.geometry.x ||
        input.directive.bounds.y !== layer.geometry.y
      )
        input.apply({
          type: "MOVE_LAYER",
          layerId: layer.id,
          previousValue: { x: layer.geometry.x, y: layer.geometry.y },
          requestedValue: {
            x: input.directive.bounds.x,
            y: input.directive.bounds.y,
          },
          source: "SYSTEM",
          clientOperationId: id(),
        });
      const moved = requireLayer(input.current(), layer.id);
      input.apply({
        type: "RESIZE_LAYER",
        layerId: moved.id,
        previousValue: {
          x: moved.geometry.x,
          y: moved.geometry.y,
          width: moved.geometry.width,
          height: moved.geometry.height,
        },
        requestedValue: input.directive.bounds,
        source: "SYSTEM",
        clientOperationId: id(),
      });
      return;
    }
    case "CHANGE_FONT_TOKEN":
      if (layer.type !== "TEXT")
        throw new CreativeEditorChatError(
          "EDIT_OPERATION_NOT_ALLOWED",
          "That layer does not use an editable font.",
        );
      input.apply(
        {
          type: "CHANGE_FONT",
          layerId: layer.id,
          previousValue: layer.text.fontToken,
          requestedValue: input.directive.fontToken,
          source: "SYSTEM",
          clientOperationId: id(),
        },
        {
          textFit: await textFit(
            layer,
            layer.text.value,
            input.directive.fontToken,
          ),
        },
      );
      return;
    case "CHANGE_COLOUR_TOKEN":
      input.apply({
        type: "CHANGE_COLOUR",
        layerId: layer.id,
        target: input.directive.target,
        previousValue: colourBefore(layer, input.directive.target),
        requestedValue: input.directive.colourToken,
        source: "SYSTEM",
        clientOperationId: id(),
      });
      return;
    case "REPLACE_IMAGE":
      if (layer.type !== "IMAGE")
        throw new CreativeEditorChatError(
          "EDIT_OPERATION_NOT_ALLOWED",
          "That layer is not an image.",
        );
      input.apply(
        {
          type: "REPLACE_IMAGE",
          layerId: layer.id,
          previousValue: layer.image.assetId,
          requestedValue: input.directive.assetId,
          source: "SYSTEM",
          clientOperationId: id(),
        },
        { eligibleAssets: input.assets },
      );
      return;
    case "SET_CROP":
      if (layer.type !== "IMAGE")
        throw new CreativeEditorChatError(
          "EDIT_OPERATION_NOT_ALLOWED",
          "That layer is not an image.",
        );
      input.apply({
        type: "SET_CROP",
        layerId: layer.id,
        previousValue: layer.image.crop,
        requestedValue: input.directive.crop,
        source: "SYSTEM",
        clientOperationId: id(),
      });
      return;
    case "CHANGE_Z_INDEX":
      input.apply({
        type: "CHANGE_Z_INDEX",
        layerId: layer.id,
        previousValue: layer.zIndex,
        requestedValue: input.directive.zIndex,
        source: "SYSTEM",
        clientOperationId: id(),
      });
      return;
    case "SHOW_LAYER":
      input.apply({
        type: "SHOW_LAYER",
        layerId: layer.id,
        previousValue: false,
        requestedValue: true,
        source: "SYSTEM",
        clientOperationId: id(),
      });
      return;
    case "HIDE_LAYER":
      input.apply({
        type: "HIDE_LAYER",
        layerId: layer.id,
        previousValue: true,
        requestedValue: false,
        source: "SYSTEM",
        clientOperationId: id(),
      });
      return;
    case "RESET_LAYER":
      input.apply(
        {
          type: "RESET_LAYER",
          layerId: layer.id,
          previousValue: layer,
          requestedValue: input.directive.source,
          source: "SYSTEM",
          clientOperationId: id(),
        },
        { resetDocument },
      );
      return;
  }
}

export async function interpretCreativeEditorInstruction(input: {
  instruction: string;
  document: EditableCreativeDocumentV1;
  generatedDocument: EditableCreativeDocumentV1;
  savedDocument: EditableCreativeDocumentV1;
  selectedLayerId: string | null;
  assets: CandidateAsset[];
  conversation: CreativeEditorConversationTurn[];
  confirmed: boolean;
  provider?: CreativeEditorChatProvider;
}) {
  const local = resolveLocalCreativeEditorCommand(input);
  if (local.kind === "HISTORY")
    return {
      plan: {
        intent: "STRUCTURED_EDIT" as const,
        operations: [],
        requiresConfirmation: false,
        estimatedCredits: 0,
        responseMessage: local.message,
        warnings: [],
      },
      contexts: [],
      localAction: local.action,
    };
  const plan =
    local.kind === "PLAN"
      ? local.plan
      : await (input.provider ?? createCreativeEditorChatProvider()).interpret({
          instruction: input.instruction,
          context: buildCreativeEditorChatContext(input),
        });
  try {
    return await compileCreativeEditPlan({ ...input, plan });
  } catch (error) {
    if (error instanceof CreativeEditorChatError) throw error;
    if (error instanceof CreativeEditError)
      throw new CreativeEditorChatError(
        error.code === "EDIT_PRECONDITION_FAILED"
          ? "EDIT_OPERATION_NOT_ALLOWED"
          : error.code,
        error.message,
      );
    throw error;
  }
}
