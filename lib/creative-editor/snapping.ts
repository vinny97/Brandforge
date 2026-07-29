import type {
  EditableCreativeDocumentV1,
  EditableCreativeLayerV1,
} from "./contracts";

export type SnapGuide = {
  orientation: "HORIZONTAL" | "VERTICAL";
  position: number;
  source: "CANVAS" | "SAFE_AREA" | "LAYER";
};

function anchors(bounds: {
  x: number;
  y: number;
  width: number;
  height: number;
}) {
  return {
    x: [bounds.x, bounds.x + bounds.width / 2, bounds.x + bounds.width],
    y: [bounds.y, bounds.y + bounds.height / 2, bounds.y + bounds.height],
  };
}

export function calculateSnappedPosition(input: {
  document: EditableCreativeDocumentV1;
  layer: EditableCreativeLayerV1;
  requested: { x: number; y: number };
  bypass?: boolean;
}) {
  if (input.bypass)
    return { position: input.requested, guides: [] as SnapGuide[] };
  const threshold = input.document.policy.snapThreshold;
  const moving = {
    x: input.requested.x,
    y: input.requested.y,
    width: input.layer.geometry.width,
    height: input.layer.geometry.height,
  };
  const movingAnchors = anchors(moving);
  const targets = [
    {
      bounds: {
        x: 0,
        y: 0,
        width: input.document.format.width,
        height: input.document.format.height,
      },
      source: "CANVAS" as const,
    },
    {
      bounds: input.document.policy.safeArea,
      source: "SAFE_AREA" as const,
    },
    ...input.document.layers
      .filter(
        (layer) =>
          layer.id !== input.layer.id &&
          layer.visible &&
          layer.semanticRole !== "BACKGROUND",
      )
      .map((layer) => ({
        bounds: layer.geometry,
        source: "LAYER" as const,
      })),
  ];
  let bestX: { distance: number; offset: number; guide: SnapGuide } | undefined;
  let bestY: { distance: number; offset: number; guide: SnapGuide } | undefined;
  for (const target of targets) {
    const targetAnchors = anchors(target.bounds);
    for (const movingX of movingAnchors.x)
      for (const targetX of targetAnchors.x) {
        const offset = targetX - movingX;
        const distance = Math.abs(offset);
        if (distance <= threshold && (!bestX || distance < bestX.distance))
          bestX = {
            distance,
            offset,
            guide: {
              orientation: "VERTICAL",
              position: targetX,
              source: target.source,
            },
          };
      }
    for (const movingY of movingAnchors.y)
      for (const targetY of targetAnchors.y) {
        const offset = targetY - movingY;
        const distance = Math.abs(offset);
        if (distance <= threshold && (!bestY || distance < bestY.distance))
          bestY = {
            distance,
            offset,
            guide: {
              orientation: "HORIZONTAL",
              position: targetY,
              source: target.source,
            },
          };
      }
  }
  return {
    position: {
      x: input.requested.x + (bestX?.offset ?? 0),
      y: input.requested.y + (bestY?.offset ?? 0),
    },
    guides: [bestX?.guide, bestY?.guide].filter((guide): guide is SnapGuide =>
      Boolean(guide),
    ),
  };
}
