import {
  editableCreativeDocumentSchema,
  type EditableCreativeDocumentV1,
} from "../contracts";
import { requireFontToken } from "../font-registry";
import { createReadonlyFabricObject } from "./object-factory";
import type {
  FabricAdapterResult,
  FabricAssetResolver,
  FabricCanvasHandle,
  FabricDocumentDescriptor,
  FabricFontResolver,
  FabricLayerMetadata,
  FabricObjectDescriptor,
} from "./types";

function metadataFor(
  layer: EditableCreativeDocumentV1["layers"][number],
): FabricLayerMetadata {
  return {
    documentLayerId: layer.id,
    layerType: layer.type,
    semanticRole: layer.semanticRole,
    friendlyName: layer.name,
  };
}

export function documentToFabricDescriptor(
  input: EditableCreativeDocumentV1,
): FabricDocumentDescriptor {
  const document = editableCreativeDocumentSchema.parse(input);
  const objects: FabricObjectDescriptor[] = document.layers
    .map((layer): FabricObjectDescriptor => {
      const common = {
        metadata: metadataFor(layer),
        bounds: {
          x: layer.geometry.x,
          y: layer.geometry.y,
          width: layer.geometry.width,
          height: layer.geometry.height,
        },
        zIndex: layer.zIndex,
        visible: layer.visible,
        locked: layer.locked,
        rotation: layer.geometry.rotation,
        interaction: {
          movable: layer.constraints.movable,
          resizable: layer.constraints.resizable,
          rotatable: layer.constraints.rotatable,
        },
        opacity:
          layer.type === "IMAGE"
            ? layer.image.opacity
            : layer.type === "SHAPE"
              ? layer.shape.opacity
              : 1,
      };
      if (layer.type === "TEXT")
        return {
          ...common,
          kind: "TEXT",
          value: layer.text.value,
          fontToken: layer.text.fontToken,
          fontSize: layer.text.fontSize,
          weight: layer.text.weight,
          lineHeight: layer.text.lineHeight,
          letterSpacing: layer.text.letterSpacing,
          alignment: layer.text.alignment.toLowerCase() as
            | "left"
            | "center"
            | "right",
          verticalAlignment: layer.text.verticalAlignment.toLowerCase() as
            | "top"
            | "center"
            | "bottom",
          measuredLines: [...layer.text.measuredLines],
          measuredHeight: layer.text.measuredHeight,
          fill: document.brandTokens.colours[layer.text.colourToken]!,
          backgroundFill: layer.text.backgroundColourToken
            ? document.brandTokens.colours[layer.text.backgroundColourToken]
            : undefined,
        };
      if (layer.type === "IMAGE")
        return {
          ...common,
          kind: "IMAGE",
          assetId: layer.image.assetId,
          fit: layer.image.fit,
          crop: layer.image.crop,
          focalPoint: layer.image.focalPoint,
          clipShape: layer.image.clipShape,
        };
      if (layer.type === "SHAPE")
        return {
          ...common,
          kind: "SHAPE",
          shapeType: layer.shape.shapeType,
          fill: layer.shape.fillColourToken
            ? document.brandTokens.colours[layer.shape.fillColourToken]
            : undefined,
          stroke: layer.shape.strokeColourToken
            ? document.brandTokens.colours[layer.shape.strokeColourToken]
            : undefined,
          strokeWidth: layer.shape.strokeWidth,
          cornerRadius: layer.shape.cornerRadius,
          renderVariant: layer.shape.renderVariant,
        };
      return {
        ...common,
        kind: "GROUP",
        childLayerIds: [...layer.group.childLayerIds],
      };
    })
    .sort((left, right) => left.zIndex - right.zIndex);
  return {
    schemaVersion: 1,
    width: document.format.width,
    height: document.format.height,
    background: document.brandTokens.colours["brand.background"]!,
    objects,
  };
}

export async function createFabricCanvasFromDocument(
  canvas: FabricCanvasHandle,
  input: EditableCreativeDocumentV1,
  assetResolver: FabricAssetResolver,
  fontResolver: FabricFontResolver,
  options: { directManipulation?: boolean } = {},
): Promise<FabricAdapterResult> {
  const descriptor = documentToFabricDescriptor(input);
  const objectByLayerId = new Map<
    string,
    import("./types").FabricObjectHandle
  >();
  const fonts = new Map<string, Promise<unknown>>();
  for (const object of descriptor.objects)
    if (object.kind === "TEXT") {
      const token = requireFontToken(object.fontToken, {
        editor: true,
        weight: object.weight,
      });
      const key = `${object.fontToken}:${object.weight}`;
      if (!fonts.has(key))
        fonts.set(key, fontResolver(token.id, object.weight));
    }
  await Promise.all(fonts.values());

  for (const descriptorObject of descriptor.objects) {
    const object = await createReadonlyFabricObject({
      descriptor: descriptorObject,
      assetResolver,
      fontResolver,
      directManipulation: options.directManipulation === true,
    });
    canvas.add(object);
    objectByLayerId.set(descriptorObject.metadata.documentLayerId, object);
  }
  canvas.renderAll();
  return {
    descriptor,
    objectByLayerId,
    dispose() {
      objectByLayerId.clear();
      canvas.clear();
    },
  };
}
