import type { EditableCreativeDocumentV1 } from "./contracts";
import { EDITABLE_DOCUMENT_SCHEMA_VERSION } from "./contracts";
import { fontTokenRegistry } from "./font-registry";
import { pilotTemplateDefinitions } from "@/lib/templates/pilot-template-definitions";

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
  directManipulation?: boolean;
  aiChat?: boolean;
  localizedImageEdit?: boolean;
}): CreativeEditorEligibility {
  const document = input.document;
  if (!document) return unsupportedEditorEligibility("EDITOR_DOCUMENT_MISSING");
  if (document.schemaVersion !== EDITABLE_DOCUMENT_SCHEMA_VERSION)
    return unsupportedEditorEligibility("EDITOR_SCHEMA_UNSUPPORTED");
  if (document.rendererVersion !== "sharp-svg-v2")
    return unsupportedEditorEligibility("EDITOR_RENDERER_UNSUPPORTED");
  const isStoredLayered = document.template.rendererKey === "stored_layered";
  if (
    !isStoredLayered &&
    !pilotTemplateDefinitions.some(
      (template) =>
        template.id === document.template.id &&
        template.version === document.template.version &&
        template.layout.rendererKey === document.template.rendererKey,
    )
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
      moveLayers: Boolean(
        input.directManipulation &&
        document.layers.some((layer) => layer.constraints.movable),
      ),
      editText: Boolean(
        input.directManipulation &&
        document.layers.some(
          (layer) =>
            layer.type === "TEXT" && !layer.constraints.permanentlyLocked,
        ),
      ),
      replaceImages: Boolean(
        input.directManipulation &&
        document.layers.some(
          (layer) => layer.type === "IMAGE" && layer.constraints.replaceable,
        ),
      ),
      cropImages: Boolean(
        input.directManipulation &&
        document.layers.some(
          (layer) => layer.type === "IMAGE" && layer.constraints.replaceable,
        ),
      ),
      aiChat: Boolean(input.directManipulation && input.aiChat),
      localizedImageEdit: Boolean(
        input.directManipulation && input.localizedImageEdit,
      ),
    },
  };
}
