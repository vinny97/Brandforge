import "server-only";

import { createHash } from "node:crypto";

import type { AssetPolicyRecord } from "@/lib/assets/asset-policy";
import { pilotTemplateDefinitions } from "@/lib/templates/pilot-template-definitions";
import {
  runTemplateRenderQa,
  type TemplateRenderQaIssue,
  type TemplateRenderQaResult,
} from "@/lib/templates/render-qa";
import type {
  TemplateRenderMetadata,
  TemplateRenderV2Result,
} from "@/lib/templates/sharp-svg-renderer-v2";

import type {
  EditableCreativeDocumentV1,
  EditableCreativeLayerV1,
} from "./contracts";
import { fontTokenRegistry } from "./font-registry";
import type { SharpCreativeRenderSpecV1 } from "./sharp-render-spec";
import { validateEditableCreativeDocument } from "./validation";

export const EDITOR_SAVE_QA_CODES = [
  "LAYER_OUTSIDE_SAFE_AREA",
  "REQUIRED_LAYER_MISSING",
  "PROTECTED_LAYER_INVALID",
  "PROHIBITED_OVERLAP",
  "INVALID_CROP",
  "OBJECT_TOO_SMALL",
  "LAYER_OUTSIDE_CANVAS",
  "ASSET_SOURCE_INCONSISTENT",
  "RENDERER_DOCUMENT_UNSUPPORTED",
] as const;

export type EditorSaveQaCode = (typeof EDITOR_SAVE_QA_CODES)[number];
export type EditorSaveQaIssue =
  | TemplateRenderQaIssue
  | {
      code: EditorSaveQaCode;
      severity: "error" | "warning";
      message: string;
      layerId?: string;
    };

export type EditorSaveQaResult = Omit<TemplateRenderQaResult, "issues"> & {
  issues: EditorSaveQaIssue[];
};

function hash(bytes: Uint8Array) {
  return createHash("sha256").update(bytes).digest("hex");
}

function bounds(layer: EditableCreativeLayerV1) {
  return {
    left: layer.geometry.x,
    top: layer.geometry.y,
    right: layer.geometry.x + layer.geometry.width,
    bottom: layer.geometry.y + layer.geometry.height,
  };
}

function overlaps(
  left: EditableCreativeLayerV1,
  right: EditableCreativeLayerV1,
) {
  const a = bounds(left);
  const b = bounds(right);
  return (
    Math.min(a.right, b.right) > Math.max(a.left, b.left) &&
    Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top)
  );
}

function documentIssues(document: EditableCreativeDocumentV1) {
  const issues: EditorSaveQaIssue[] = [];
  const canvas = {
    left: 0,
    top: 0,
    right: document.format.width,
    bottom: document.format.height,
  };
  for (const layer of document.layers) {
    const box = bounds(layer);
    const layerSafeBounds =
      layer.constraints.safeBounds ?? document.policy.safeArea;
    const layerSafe = {
      left: layerSafeBounds.x,
      top: layerSafeBounds.y,
      right: layerSafeBounds.x + layerSafeBounds.width,
      bottom: layerSafeBounds.y + layerSafeBounds.height,
    };
    if (
      layer.constraints.required &&
      (!layer.visible ||
        (layer.type === "TEXT" && !layer.text.value.trim()) ||
        (layer.type === "IMAGE" && !layer.image.assetId))
    )
      issues.push({
        code: "REQUIRED_LAYER_MISSING",
        severity: "error",
        message: `${layer.name} is required for this design.`,
        layerId: layer.id,
      });
    if (
      layer.visible &&
      layer.constraints.required &&
      (layer.constraints.movable || layer.constraints.resizable) &&
      (box.left < layerSafe.left ||
        box.top < layerSafe.top ||
        box.right > layerSafe.right ||
        box.bottom > layerSafe.bottom)
    )
      issues.push({
        code: "LAYER_OUTSIDE_SAFE_AREA",
        severity: "error",
        message: `${layer.name} is outside the safe area.`,
        layerId: layer.id,
      });
    if (
      layer.visible &&
      (box.right <= canvas.left ||
        box.bottom <= canvas.top ||
        box.left >= canvas.right ||
        box.top >= canvas.bottom)
    )
      issues.push({
        code: "LAYER_OUTSIDE_CANVAS",
        severity: "error",
        message: `${layer.name} is completely outside the canvas.`,
        layerId: layer.id,
      });
    if (
      layer.geometry.width < (layer.constraints.minWidth ?? 2) ||
      layer.geometry.height < (layer.constraints.minHeight ?? 2)
    )
      issues.push({
        code: "OBJECT_TOO_SMALL",
        severity: "error",
        message: `${layer.name} is too small to publish.`,
        layerId: layer.id,
      });
    if (
      layer.constraints.permanentlyLocked &&
      (!layer.locked ||
        layer.constraints.movable ||
        layer.constraints.resizable ||
        layer.constraints.hideable ||
        layer.constraints.deletable)
    )
      issues.push({
        code: "PROTECTED_LAYER_INVALID",
        severity: "error",
        message: `${layer.name} no longer has its protected settings.`,
        layerId: layer.id,
      });
    if (
      layer.type === "IMAGE" &&
      (layer.image.crop.x < 0 ||
        layer.image.crop.y < 0 ||
        layer.image.crop.width <= 0 ||
        layer.image.crop.height <= 0 ||
        layer.image.crop.x + layer.image.crop.width > 1 ||
        layer.image.crop.y + layer.image.crop.height > 1)
    )
      issues.push({
        code: "INVALID_CROP",
        severity: "error",
        message: `${layer.name} has an invalid crop.`,
        layerId: layer.id,
      });
    for (const forbiddenId of layer.constraints.forbiddenOverlapLayerIds ??
      []) {
      const forbidden = document.layers.find(
        (candidate) => candidate.id === forbiddenId,
      );
      if (
        forbidden &&
        forbidden.visible &&
        layer.visible &&
        overlaps(layer, forbidden)
      )
        issues.push({
          code: "PROHIBITED_OVERLAP",
          severity: "error",
          message: `${layer.name} overlaps required content.`,
          layerId: layer.id,
        });
    }
  }
  if (
    document.rendererVersion !== "sharp-svg-v2" ||
    document.schemaVersion !== 1
  )
    issues.push({
      code: "RENDERER_DOCUMENT_UNSUPPORTED",
      severity: "error",
      message: "This design version cannot be rendered.",
    });
  const referenced = document.layers.flatMap((layer) =>
    layer.type === "IMAGE" ? [layer.image.assetId] : [],
  );
  if (
    referenced.length !== document.sourceAssetIds.length ||
    referenced.some((id) => !document.sourceAssetIds.includes(id))
  )
    issues.push({
      code: "ASSET_SOURCE_INCONSISTENT",
      severity: "error",
      message: "The design’s image references are inconsistent.",
    });
  return issues;
}

function renderMetadata(input: {
  document: EditableCreativeDocumentV1;
  assets: Map<string, Uint8Array>;
  mimeType: "image/png" | "image/jpeg";
}): TemplateRenderMetadata {
  const text = (role: "HEADLINE" | "BODY_TEXT" | "CTA") => {
    const layer = input.document.layers.find(
      (candidate) =>
        candidate.type === "TEXT" && candidate.semanticRole === role,
    );
    return layer?.type === "TEXT"
      ? {
          lines: layer.text.measuredLines,
          overflow: layer.text.overflow,
        }
      : { lines: [], overflow: false };
  };
  const textBox = (role: "HEADLINE" | "BODY_TEXT" | "CTA") => {
    const layer = input.document.layers.find(
      (candidate) =>
        candidate.type === "TEXT" && candidate.semanticRole === role,
    );
    return layer?.type === "TEXT"
      ? {
          x: layer.geometry.x,
          y: layer.geometry.y,
          width: layer.text.measuredWidth,
          height: layer.text.measuredHeight,
          maximumWidth: layer.geometry.width,
          maximumHeight: layer.geometry.height,
          fontSize: layer.text.fontSize,
        }
      : {
          x: 0,
          y: 0,
          width: 0,
          height: 0,
          maximumWidth: 0,
          maximumHeight: 0,
          fontSize: 0,
        };
  };
  const logo = input.document.layers.find(
    (layer) => layer.type === "IMAGE" && layer.semanticRole === "LOGO",
  );
  const product = input.document.layers.find(
    (layer) => layer.type === "IMAGE" && layer.semanticRole === "PRODUCT_IMAGE",
  );
  return {
    rendererVersion: "sharp-svg-v2",
    templateId: input.document.template.id,
    templateVersion: input.document.template.version,
    format: input.document.format.key,
    platform: input.document.format.platform ?? "INSTAGRAM",
    width: input.document.format.width,
    height: input.document.format.height,
    outputMimeType: input.mimeType,
    copyHash: createHash("sha256")
      .update(
        input.document.layers
          .filter((layer) => layer.type === "TEXT")
          .map((layer) => (layer.type === "TEXT" ? layer.text.value : ""))
          .join("\n"),
      )
      .digest("hex"),
    imageHashes: input.document.sourceAssetIds.map((assetId) =>
      hash(input.assets.get(assetId) ?? new Uint8Array()),
    ),
    ...(logo?.type === "IMAGE" && input.assets.get(logo.image.assetId)
      ? { logoHash: hash(input.assets.get(logo.image.assetId)!) }
      : {}),
    textLines: {
      headline: text("HEADLINE"),
      supportingText: text("BODY_TEXT"),
      cta: text("CTA"),
    },
    textBoxes: {
      headline: textBox("HEADLINE"),
      supportingText: textBox("BODY_TEXT"),
      cta: textBox("CTA"),
    },
    focalPosition:
      product?.type === "IMAGE" ? product.image.focalPoint : { x: 0.5, y: 0.5 },
  };
}

export async function runEditorSaveQa(input: {
  document: EditableCreativeDocumentV1;
  spec: SharpCreativeRenderSpecV1;
  rendered: {
    bytes: Uint8Array;
    width: number;
    height: number;
    mimeType: "image/png" | "image/jpeg";
  };
  assets: Map<string, Uint8Array>;
  sourceAssets: AssetPolicyRecord[];
}) {
  const document = validateEditableCreativeDocument(input.document);
  const metadata = renderMetadata({
    document,
    assets: input.assets,
    mimeType: input.rendered.mimeType,
  });
  const rendered: TemplateRenderV2Result = {
    ...input.rendered,
    metadata,
  };
  const headingToken = document.layers.find(
    (layer) => layer.type === "TEXT" && layer.semanticRole === "HEADLINE",
  );
  const bodyToken = document.layers.find(
    (layer) => layer.type === "TEXT" && layer.semanticRole === "BODY_TEXT",
  );
  const template = pilotTemplateDefinitions.find(
    (candidate) =>
      candidate.id === document.template.id &&
      candidate.version === document.template.version,
  );
  if (!template)
    throw new Error(`No QA definition exists for ${document.template.id}.`);
  const base = await runTemplateRenderQa({
    rendered,
    template,
    brand: {
      name: document.brandTokens.name,
      primaryColour: document.brandTokens.colours["brand.primary"]!,
      accentColour: document.brandTokens.colours["brand.accent"]!,
      backgroundColour: document.brandTokens.colours["brand.background"]!,
      foregroundColour: document.brandTokens.colours["brand.foreground"]!,
      headingFont:
        headingToken?.type === "TEXT"
          ? fontTokenRegistry.get(headingToken.text.fontToken)
              ?.serverFontIdentifier
          : "Arial",
      bodyFont:
        bodyToken?.type === "TEXT"
          ? fontTokenRegistry.get(bodyToken.text.fontToken)
              ?.serverFontIdentifier
          : "Arial",
    },
    workspaceId: document.workspaceId,
    brandId: document.brandId,
    sourceAssets: input.sourceAssets,
    allowedFonts: [...fontTokenRegistry.values()].map(
      (font) => font.serverFontIdentifier,
    ),
  });
  const issues = [...base.issues, ...documentIssues(document)];
  return {
    passed: !issues.some((issue) => issue.severity === "error"),
    score: Math.max(
      0,
      100 -
        issues.reduce(
          (total, issue) => total + (issue.severity === "error" ? 20 : 5),
          0,
        ),
    ),
    issues,
    renderMetadata: base.renderMetadata,
  } satisfies EditorSaveQaResult;
}

export function editorSaveQaUserMessage(result: EditorSaveQaResult) {
  const codes = new Set(result.issues.map((issue) => issue.code));
  if (codes.has("TEXT_OVERFLOW")) return "The headline does not fit.";
  if (codes.has("LAYER_OUTSIDE_SAFE_AREA"))
    return "A required layer is outside the safe area.";
  if (
    codes.has("ASSET_NOT_APPROVED") ||
    codes.has("ASSET_NEEDS_REVIEW") ||
    codes.has("ASSET_DO_NOT_USE") ||
    codes.has("ASSET_UNSUITABLE")
  )
    return "This image is not approved for use.";
  if (codes.has("PROHIBITED_OVERLAP"))
    return "Move the CTA away from the required text.";
  return "The final design could not be rendered.";
}
