import { outputDimensions } from "@/lib/domain/types";
import { pilotTemplateDefinitions } from "@/lib/templates/pilot-template-definitions";

import {
  EDITABLE_DOCUMENT_MAX_BYTES,
  editableCreativeDocumentSchema,
  resolvedCreativeLayoutSchema,
  type AssetValidationRecord,
  type EditableCreativeDocumentV1,
  type EditableCreativeLayerV1,
  type ResolvedCreativeLayoutV1,
} from "./contracts";
import { canonicalSerialize } from "./checksum";
import { requireFontToken } from "./font-registry";
import {
  BENEFIT_CHECKLIST_TEMPLATE_ID,
  BENEFIT_CHECKLIST_TEMPLATE_VERSION,
} from "./benefit-checklist-resolver";
import {
  PEDESTAL_TEMPLATE_ID,
  PEDESTAL_TEMPLATE_VERSION,
} from "./pedestal-resolver";

const PEDESTAL_REQUIRED_ELEMENTS = new Set([
  "canvasBackground",
  "primaryProduct",
  "imageScrim",
  "pedestalDecoration",
  "brandWordmark",
  "headline",
  "supportingText",
  "cta",
]);
const PEDESTAL_COLOUR_TOKENS = new Set([
  "brand.primary",
  "brand.accent",
  "brand.background",
  "brand.foreground",
  "fixed.white",
]);
const BENEFIT_CHECKLIST_REQUIRED_ELEMENTS = new Set([
  "canvasBackground",
  "accentBand",
  "brandName",
  "headline",
  "proofMarker0",
  "proofPoint0",
  "proofMarker1",
  "proofPoint1",
  "proofMarker2",
  "proofPoint2",
  "cta",
]);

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

function effectiveLayerSafeBounds(
  value: ResolvedCreativeLayoutV1 | EditableCreativeDocumentV1,
  layer: EditableCreativeLayerV1,
) {
  const safeBounds = layer.constraints.safeBounds;
  if (
    safeBounds &&
    (layer.constraints.movable || layer.constraints.resizable) &&
    ["pedestal_product", "benefit_checklist", "stored_layered"].includes(
      value.template.rendererKey,
    ) &&
    layer.type === "TEXT"
  )
    return value.policy.safeArea;
  return safeBounds;
}

function assertProtectedLayer(layer: EditableCreativeLayerV1) {
  if (!layer.constraints.permanentlyLocked) return;
  if (
    !layer.locked ||
    layer.constraints.movable ||
    layer.constraints.resizable ||
    layer.constraints.rotatable ||
    layer.constraints.deletable ||
    layer.constraints.hideable ||
    layer.constraints.reorderable ||
    layer.constraints.replaceable
  )
    throw new Error(`Protected layer ${layer.id} cannot become editable.`);
}

function assertLayerSet(
  value: ResolvedCreativeLayoutV1 | EditableCreativeDocumentV1,
) {
  const ids = new Set<string>();
  const zIndexes = new Set<number>();
  const elementKeys = new Set<string>();
  const canvas = {
    x: 0,
    y: 0,
    width: value.format.width,
    height: value.format.height,
  };
  for (const layer of value.layers) {
    if (ids.has(layer.id)) throw new Error(`Duplicate layer ID ${layer.id}.`);
    if (zIndexes.has(layer.zIndex))
      throw new Error(`Duplicate z-index ${layer.zIndex}.`);
    ids.add(layer.id);
    zIndexes.add(layer.zIndex);
    elementKeys.add(layer.binding.templateElementKey);
    if (!contained(layer.geometry, canvas))
      throw new Error(`Layer ${layer.id} exceeds the canvas bounds.`);
    const safeBounds = effectiveLayerSafeBounds(value, layer);
    if (safeBounds && !contained(layer.geometry, safeBounds))
      throw new Error(`Layer ${layer.id} exceeds its safe bounds.`);
    assertProtectedLayer(layer);
    if (layer.type === "TEXT") {
      requireFontToken(layer.text.fontToken, {
        editor: true,
        weight: layer.text.weight,
      });
      if (
        layer.text.fontSize < layer.text.minimumFontSize ||
        layer.text.overflow ||
        layer.text.measuredWidth > layer.geometry.width ||
        layer.text.measuredHeight > layer.geometry.height
      )
        throw new Error(`Text layer ${layer.id} does not fit its bounds.`);
      if (!layer.constraints.allowedFontTokens?.includes(layer.text.fontToken))
        throw new Error(`Text layer ${layer.id} uses an invalid font token.`);
      for (const token of [
        layer.text.colourToken,
        layer.text.backgroundColourToken,
      ].filter((item): item is string => Boolean(item))) {
        if (
          !(token in value.brandTokens.colours) ||
          !layer.constraints.allowedColourTokens?.includes(token)
        )
          throw new Error(
            `Text layer ${layer.id} uses an invalid colour token.`,
          );
      }
    }
    if (layer.type === "SHAPE") {
      for (const token of [
        layer.shape.fillColourToken,
        layer.shape.strokeColourToken,
      ].filter((item): item is string => Boolean(item)))
        if (!(token in value.brandTokens.colours))
          throw new Error(
            `Shape layer ${layer.id} uses an invalid colour token.`,
          );
    }
  }
  if (value.template.rendererKey === "stored_layered") {
    if (!elementKeys.has("canvasBackground"))
      throw new Error("Stored layered template requires canvasBackground.");
    if (
      !value.layers.some(
        (layer) => layer.type === "TEXT" && layer.semanticRole === "HEADLINE",
      )
    )
      throw new Error("Stored layered template requires a HEADLINE text layer.");
    return;
  }
  const requiredElements =
    value.template.rendererKey === "benefit_checklist"
      ? BENEFIT_CHECKLIST_REQUIRED_ELEMENTS
      : PEDESTAL_REQUIRED_ELEMENTS;
  for (const required of requiredElements)
    if (!elementKeys.has(required))
      throw new Error(`Required pedestal layer ${required} is missing.`);
}

function assertSupportedVisualContract(
  value: ResolvedCreativeLayoutV1 | EditableCreativeDocumentV1,
) {
  if (value.template.rendererKey === "stored_layered") {
    const expected = outputDimensions[value.format.key];
    if (
      expected.width !== value.format.width ||
      expected.height !== value.format.height
    )
      throw new Error("Document dimensions do not match the output format.");
    return;
  }
  const isPedestal =
    value.template.version === PEDESTAL_TEMPLATE_VERSION &&
    value.template.rendererKey === "pedestal_product" &&
    pilotTemplateDefinitions.some(
      (candidate) =>
        candidate.id === value.template.id &&
        candidate.version === value.template.version,
    );
  const isBenefitChecklist =
    value.template.version === BENEFIT_CHECKLIST_TEMPLATE_VERSION &&
    value.template.rendererKey === "benefit_checklist" &&
    pilotTemplateDefinitions.some(
      (candidate) =>
        candidate.id === value.template.id &&
        candidate.version === value.template.version,
    );
  if (!isPedestal && !isBenefitChecklist)
    throw new Error(
      `Unsupported editable template ${value.template.id} v${value.template.version}.`,
    );
  const template = pilotTemplateDefinitions.find(
    (candidate) =>
      candidate.id === value.template.id &&
      candidate.version === value.template.version,
  );
  if (!template)
    throw new Error("Editable template definition is unavailable.");
  if (!template.supportedFormats.includes(value.format.key))
    throw new Error(`Unsupported editable format ${value.format.key}.`);
  const expected = outputDimensions[value.format.key];
  if (
    expected.width !== value.format.width ||
    expected.height !== value.format.height
  )
    throw new Error("Document dimensions do not match the output format.");
}

function assertSourceAssetConsistency(
  value: ResolvedCreativeLayoutV1 | EditableCreativeDocumentV1,
) {
  const declared = new Set(value.sourceAssetIds);
  const referenced = value.layers.flatMap((layer) =>
    layer.type === "IMAGE" ? [layer.image.assetId] : [],
  );
  if (
    declared.size !== value.sourceAssetIds.length ||
    referenced.some((id) => !declared.has(id)) ||
    value.sourceAssetIds.some((id) => !referenced.includes(id))
  )
    throw new Error("Source asset IDs do not match the image layers.");
}

function assertColourTokenRegistry(
  value: ResolvedCreativeLayoutV1 | EditableCreativeDocumentV1,
) {
  const tokens = Object.keys(value.brandTokens.colours);
  if (
    tokens.length !== PEDESTAL_COLOUR_TOKENS.size ||
    tokens.some((token) => !PEDESTAL_COLOUR_TOKENS.has(token))
  )
    throw new Error("Document contains an unapproved colour token.");
  if (value.brandTokens.colours["fixed.white"] !== "#FFFFFF")
    throw new Error("The fixed white colour token cannot be changed.");
}

export function validateResolvedCreativeLayout(value: unknown) {
  const layout = resolvedCreativeLayoutSchema.parse(value);
  assertSupportedVisualContract(layout);
  assertLayerSet(layout);
  assertColourTokenRegistry(layout);
  assertSourceAssetConsistency(layout);
  return layout;
}

export function validateEditableCreativeDocument(value: unknown) {
  const document = editableCreativeDocumentSchema.parse(value);
  if (
    Buffer.byteLength(canonicalSerialize(document), "utf8") >
    EDITABLE_DOCUMENT_MAX_BYTES
  )
    throw new Error("Editable creative document exceeds the size limit.");
  assertSupportedVisualContract(document);
  assertLayerSet(document);
  assertColourTokenRegistry(document);
  assertSourceAssetConsistency(document);
  return document;
}

export function validateDocumentBrandSnapshot(input: {
  document: EditableCreativeDocumentV1;
  brand: {
    id: string;
    workspaceId: string;
    name: string;
    primaryColour: string;
    accentColour: string;
    backgroundColour: string;
    foregroundColour: string;
  };
}) {
  const document = validateEditableCreativeDocument(input.document);
  if (
    document.brandId !== input.brand.id ||
    document.workspaceId !== input.brand.workspaceId
  )
    throw new Error("Document brand snapshot is outside the server tenant.");
  const expected = {
    "brand.primary": input.brand.primaryColour.toUpperCase(),
    "brand.accent": input.brand.accentColour.toUpperCase(),
    "brand.background": input.brand.backgroundColour.toUpperCase(),
    "brand.foreground": input.brand.foregroundColour.toUpperCase(),
    "fixed.white": "#FFFFFF",
  };
  if (JSON.stringify(document.brandTokens.colours) !== JSON.stringify(expected))
    throw new Error(
      "Document colour tokens do not match the server brand snapshot.",
    );
  if (document.brandTokens.name !== input.brand.name)
    throw new Error(
      "Document brand name does not match the server brand snapshot.",
    );
  return document;
}

export function validateEditableDocumentAssets(input: {
  document: EditableCreativeDocumentV1;
  workspaceId: string;
  brandId: string;
  assets: AssetValidationRecord[];
}) {
  const document = validateEditableCreativeDocument(input.document);
  if (
    document.workspaceId !== input.workspaceId ||
    document.brandId !== input.brandId
  )
    throw new Error(
      "Editable document tenant does not match the server context.",
    );
  const assets = new Map(input.assets.map((asset) => [asset.id, asset]));
  for (const assetId of document.sourceAssetIds) {
    const asset = assets.get(assetId);
    if (
      !asset ||
      asset.workspaceId !== input.workspaceId ||
      asset.brandId !== input.brandId
    )
      throw new Error(`Asset ${assetId} is outside the document tenant.`);
    if (asset.doNotUse || asset.approvalStatus === "REJECTED")
      throw new Error(`Asset ${assetId} is not eligible for editor use.`);
    if (
      document.status === "SAVED" &&
      (asset.approvalStatus !== "APPROVED" ||
        asset.eligibilityStatus !== "READY_TO_USE")
    )
      throw new Error(
        `Saved document asset ${assetId} must be approved and ready to use.`,
      );
  }
  return document;
}
