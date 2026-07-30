import type {
  EditableCreativeDocumentV1,
  EditableCreativeLayerV1,
} from "../contracts";
import type { CreativeEditBatch } from "../history";

export type FabricLayerMetadata = {
  documentLayerId: string;
  layerType: EditableCreativeLayerV1["type"];
  semanticRole: EditableCreativeLayerV1["semanticRole"];
  friendlyName: string;
};

export type FabricAssetPreview = {
  url: string;
  width: number;
  height: number;
};

export type EditorAssetOption = FabricAssetPreview & {
  id: string;
  label: string;
  source: "UPLOAD" | "WEBSITE_IMPORT" | "AI_GENERATED";
};

export type FabricAssetResolver = (
  assetId: string,
) => Promise<FabricAssetPreview>;

export type FabricFontResolution = {
  family: string;
  fallback: string;
};

export type FabricFontResolver = (
  fontToken: string,
  weight: number,
) => Promise<FabricFontResolution>;

export type FabricObjectHandle = {
  set: (properties: Record<string, unknown>) => FabricObjectHandle;
  setCoords?: () => unknown;
  visible?: boolean;
  left?: number;
  top?: number;
  width?: number;
  height?: number;
  scaleX?: number;
  scaleY?: number;
  angle?: number;
  documentLayerId?: string;
  semanticRole?: string;
  friendlyName?: string;
  clipPath?: FabricObjectHandle;
};

export type FabricCanvasHandle = {
  add: (object: FabricObjectHandle) => unknown;
  clear: () => unknown;
  renderAll: () => unknown;
};

export type FabricObjectDescriptor =
  | {
      kind: "TEXT";
      metadata: FabricLayerMetadata;
      bounds: { x: number; y: number; width: number; height: number };
      zIndex: number;
      visible: boolean;
      locked: boolean;
      rotation: number;
      value: string;
      fontToken: string;
      fontSize: number;
      weight: number;
      lineHeight: number;
      letterSpacing: number;
      alignment: "left" | "center" | "right";
      verticalAlignment: "top" | "center" | "bottom";
      measuredLines: string[];
      measuredHeight: number;
      fill: string;
      backgroundFill?: string;
      opacity: number;
      interaction: FabricObjectInteraction;
    }
  | {
      kind: "IMAGE";
      metadata: FabricLayerMetadata;
      bounds: { x: number; y: number; width: number; height: number };
      zIndex: number;
      visible: boolean;
      locked: boolean;
      rotation: number;
      assetId: string;
      fit: "COVER" | "CONTAIN";
      crop: { x: number; y: number; width: number; height: number };
      focalPoint: { x: number; y: number };
      clipShape: "RECTANGLE" | "ROUNDED_RECTANGLE" | "ELLIPSE";
      opacity: number;
      interaction: FabricObjectInteraction;
    }
  | {
      kind: "SHAPE";
      metadata: FabricLayerMetadata;
      bounds: { x: number; y: number; width: number; height: number };
      zIndex: number;
      visible: boolean;
      locked: boolean;
      rotation: number;
      shapeType: "RECTANGLE" | "ELLIPSE" | "LINE";
      fill?: string;
      stroke?: string;
      strokeWidth: number;
      cornerRadius: number;
      renderVariant: "SOLID" | "PEDESTAL_DECORATION";
      opacity: number;
      interaction: FabricObjectInteraction;
    }
  | {
      kind: "GROUP";
      metadata: FabricLayerMetadata;
      bounds: { x: number; y: number; width: number; height: number };
      zIndex: number;
      visible: boolean;
      locked: boolean;
      rotation: number;
      childLayerIds: string[];
      opacity: number;
      interaction: FabricObjectInteraction;
    };

export type FabricObjectInteraction = {
  movable: boolean;
  resizable: boolean;
  rotatable: boolean;
};

export type FabricDocumentDescriptor = {
  schemaVersion: 1;
  width: number;
  height: number;
  background: string;
  objects: FabricObjectDescriptor[];
};

export type FabricAdapterResult = {
  descriptor: FabricDocumentDescriptor;
  objectByLayerId: Map<string, FabricObjectHandle>;
  dispose: () => void;
};

export type ReadonlyCreativeEditorPayload = {
  workspaceId: string;
  autosave: boolean;
  saveEnabled: boolean;
  versionHistoryEnabled: boolean;
  aiChatEnabled: boolean;
  localizedImageEditEnabled: boolean;
  project: {
    id: string;
    title: string;
    versionId: string;
    versionNumber: number;
  };
  document: EditableCreativeDocumentV1;
  resetDocuments: {
    generated: EditableCreativeDocumentV1;
    saved: EditableCreativeDocumentV1;
  };
  operationHistory: CreativeEditBatch[];
  versionHistory: Array<{
    id: string;
    versionNumber: number;
    createdAt: string;
    actorLabel: string;
    summary: string;
    source: string;
    qaStatus: "PASSED" | "FAILED" | "NOT_RECORDED";
    thumbnailUrl: string | null;
    current: boolean;
  }>;
  assetPreviews: Record<string, FabricAssetPreview>;
  assetOptions: EditorAssetOption[];
};
