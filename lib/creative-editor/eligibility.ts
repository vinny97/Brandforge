import type { EditableCreativeDocumentV1 } from "./contracts";
import { EDITABLE_DOCUMENT_SCHEMA_VERSION } from "./contracts";
import { fontTokenRegistry } from "./font-registry";
import {
  PEDESTAL_TEMPLATE_ID,
  PEDESTAL_TEMPLATE_VERSION,
} from "./pedestal-resolver";

export const creativeEditorFailureReasons = [
  "EDITOR_DOCUMENT_MISSING",
  "EDITOR_SCHEMA_UNSUPPORTED",
  "EDITOR_TEMPLATE_NOT_QUALIFIED",
  "EDITOR_RENDERER_UNSUPPORTED",
  "EDITOR_FONT_UNAVAILABLE",
  "EDITOR_ASSET_UNAVAILABLE",
  "EDITOR_LEGACY_CREATIVE",
  "EDITOR_NOT_AUTHORIZED",
] as const;

export type CreativeEditorFailureReason =
  (typeof creativeEditorFailureReasons)[number];

export type CreativeEditorEligibility = {
  eligible: boolean;
  mode: "STRUCTURED" | "HYBRID" | "FLAT_LIMITED" | "UNSUPPORTED";
  reasonCode?: CreativeEditorFailureReason;
  capabilities: {
    moveLayers: boolean;
    editText: boolean;
    replaceImages: boolean;
    cropImages: boolean;
    aiChat: boolean;
    localizedImageEdit: boolean;
  };
};

const noCapabilities = {
  moveLayers: false,
  editText: false,
  replaceImages: false,
  cropImages: false,
  aiChat: false,
  localizedImageEdit: false,
} as const;

export function unsupportedEditorEligibility(
  reasonCode: CreativeEditorFailureReason,
): CreativeEditorEligibility {
  return {
    eligible: false,
    mode: "UNSUPPORTED",
    reasonCode,
    capabilities: { ...noCapabilities },
  };
}

export function evaluateCreativeEditorEligibility(input: {
  document?: EditableCreativeDocumentV1 | null;
  referencedAssetIds?: Iterable<string>;
}): CreativeEditorEligibility {
  const document = input.document;
  if (!document) return unsupportedEditorEligibility("EDITOR_DOCUMENT_MISSING");
  if (document.schemaVersion !== EDITABLE_DOCUMENT_SCHEMA_VERSION)
    return unsupportedEditorEligibility("EDITOR_SCHEMA_UNSUPPORTED");
  if (document.rendererVersion !== "sharp-svg-v2")
    return unsupportedEditorEligibility("EDITOR_RENDERER_UNSUPPORTED");
  if (
    document.template.id !== PEDESTAL_TEMPLATE_ID ||
    document.template.version !== PEDESTAL_TEMPLATE_VERSION ||
    document.template.rendererKey !== "pedestal_product"
  )
    return unsupportedEditorEligibility("EDITOR_TEMPLATE_NOT_QUALIFIED");

  const unavailableFont = document.layers.some((layer) => {
    if (layer.type !== "TEXT") return false;
    const token = fontTokenRegistry.get(layer.text.fontToken);
    return (
      !token ||
      token.status !== "ACTIVE" ||
      !token.editorEligible ||
      !token.supportedWeights.includes(layer.text.weight)
    );
  });
  if (unavailableFont)
    return unsupportedEditorEligibility("EDITOR_FONT_UNAVAILABLE");

  const availableAssets = new Set(input.referencedAssetIds ?? []);
  if (document.sourceAssetIds.some((assetId) => !availableAssets.has(assetId)))
    return unsupportedEditorEligibility("EDITOR_ASSET_UNAVAILABLE");

  return {
    eligible: true,
    mode: "STRUCTURED",
    capabilities: {
      // E2 is intentionally inspection-only. Later phase flags can widen this
      // result without allowing client input to do so.
      ...noCapabilities,
    },
  };
}
