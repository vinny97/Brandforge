import type { SharpCreativeRenderSpecV1 } from "../sharp-render-spec";
import type { FabricDocumentDescriptor } from "./types";

export type PreviewParityIssue = {
  code:
    | "CANVAS_DIMENSIONS"
    | "LAYER_COUNT"
    | "LAYER_ORDER"
    | "LAYER_BOUNDS"
    | "VISIBILITY"
    | "TEXT_VALUE"
    | "IMAGE_CROP"
    | "ROTATION";
  layerId?: string;
};

function close(left: number, right: number, tolerance: number) {
  return Math.abs(left - right) <= tolerance;
}

export function compareFabricAndSharpStructure(input: {
  fabric: FabricDocumentDescriptor;
  sharp: SharpCreativeRenderSpecV1;
  geometryTolerance?: number;
}): PreviewParityIssue[] {
  const issues: PreviewParityIssue[] = [];
  const tolerance = input.geometryTolerance ?? 0.01;
  if (
    input.fabric.width !== input.sharp.width ||
    input.fabric.height !== input.sharp.height
  )
    issues.push({ code: "CANVAS_DIMENSIONS" });
  if (input.fabric.objects.length !== input.sharp.layers.length)
    issues.push({ code: "LAYER_COUNT" });
  const sharpById = new Map(
    input.sharp.layers.map((layer) => [layer.id, layer]),
  );
  input.fabric.objects.forEach((object, index) => {
    const id = object.metadata.documentLayerId;
    const layer = sharpById.get(id);
    if (!layer) return issues.push({ code: "LAYER_COUNT", layerId: id });
    if (input.sharp.layers[index]?.id !== id)
      issues.push({ code: "LAYER_ORDER", layerId: id });
    const geometry = layer.geometry;
    if (
      !close(object.bounds.x, geometry.x, tolerance) ||
      !close(object.bounds.y, geometry.y, tolerance) ||
      !close(object.bounds.width, geometry.width, tolerance) ||
      !close(object.bounds.height, geometry.height, tolerance)
    )
      issues.push({ code: "LAYER_BOUNDS", layerId: id });
    if (object.visible !== layer.visible)
      issues.push({ code: "VISIBILITY", layerId: id });
    if (!close(object.rotation, geometry.rotation, tolerance))
      issues.push({ code: "ROTATION", layerId: id });
    if (
      object.kind === "TEXT" &&
      layer.type === "TEXT" &&
      object.value !== layer.text.value
    )
      issues.push({ code: "TEXT_VALUE", layerId: id });
    if (
      object.kind === "IMAGE" &&
      layer.type === "IMAGE" &&
      JSON.stringify(object.crop) !== JSON.stringify(layer.image.crop)
    )
      issues.push({ code: "IMAGE_CROP", layerId: id });
  });
  return issues;
}
