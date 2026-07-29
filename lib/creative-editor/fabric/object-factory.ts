import { containScale, normalizedCropToSourceRectangle } from "./geometry";
import { loadFabricBrowserRuntime } from "./runtime-loader";
import type {
  FabricAssetResolver,
  FabricFontResolver,
  FabricObjectHandle,
  FabricObjectDescriptor,
} from "./types";

type EditorFabricObject = FabricObjectHandle & {
  scaleX?: number;
  scaleY?: number;
};

type FabricRuntime = {
  Textbox: new (
    text: string,
    options: Record<string, unknown>,
  ) => EditorFabricObject;
  Rect: new (options: Record<string, unknown>) => EditorFabricObject;
  Ellipse: new (options: Record<string, unknown>) => EditorFabricObject;
  Line: new (
    coordinates: number[],
    options: Record<string, unknown>,
  ) => EditorFabricObject;
  Group: new (
    objects: EditorFabricObject[],
    options: Record<string, unknown>,
  ) => EditorFabricObject;
  FabricImage: {
    fromURL: (
      url: string,
      options: Record<string, unknown>,
    ) => Promise<EditorFabricObject>;
  };
};

function applyReadonlyProperties(
  object: EditorFabricObject,
  descriptor: FabricObjectDescriptor,
  directManipulation: boolean,
) {
  const editable = directManipulation && !descriptor.locked;
  object.set({
    left: descriptor.bounds.x,
    top: descriptor.bounds.y,
    angle: descriptor.rotation,
    opacity: descriptor.opacity,
    visible: descriptor.visible,
    selectable: true,
    evented: true,
    hasControls: editable && descriptor.interaction.resizable,
    hasBorders: true,
    lockMovementX: !editable || !descriptor.interaction.movable,
    lockMovementY: !editable || !descriptor.interaction.movable,
    lockRotation: !editable || !descriptor.interaction.rotatable,
    lockScalingX: !editable || !descriptor.interaction.resizable,
    lockScalingY: !editable || !descriptor.interaction.resizable,
    lockScalingFlip: true,
    transparentCorners: false,
    cornerColor: "#ff5c35",
    cornerStrokeColor: "#ffffff",
    borderColor: "#ff5c35",
    cornerSize: 11,
    touchCornerSize: 28,
    hoverCursor: "pointer",
    moveCursor: "pointer",
    objectCaching: false,
  });
  object.documentLayerId = descriptor.metadata.documentLayerId;
  object.semanticRole = descriptor.metadata.semanticRole;
  object.friendlyName = descriptor.metadata.friendlyName;
  return object;
}

function clipPathFor(
  fabric: FabricRuntime,
  descriptor: Extract<FabricObjectDescriptor, { kind: "IMAGE" }>,
) {
  const common = {
    originX: "center" as const,
    originY: "center" as const,
    left: 0,
    top: 0,
  };
  if (descriptor.clipShape === "ELLIPSE")
    return new fabric.Ellipse({
      ...common,
      rx: descriptor.bounds.width / 2,
      ry: descriptor.bounds.height / 2,
    });
  return new fabric.Rect({
    ...common,
    width: descriptor.bounds.width,
    height: descriptor.bounds.height,
    rx:
      descriptor.clipShape === "ROUNDED_RECTANGLE"
        ? Math.min(descriptor.bounds.width, descriptor.bounds.height) * 0.08
        : 0,
    ry:
      descriptor.clipShape === "ROUNDED_RECTANGLE"
        ? Math.min(descriptor.bounds.width, descriptor.bounds.height) * 0.08
        : 0,
  });
}

export async function createReadonlyFabricObject(input: {
  descriptor: FabricObjectDescriptor;
  assetResolver: FabricAssetResolver;
  fontResolver: FabricFontResolver;
  directManipulation?: boolean;
}): Promise<FabricObjectHandle> {
  const fabric = (await loadFabricBrowserRuntime()) as unknown as FabricRuntime;
  const descriptor = input.descriptor;
  if (descriptor.kind === "TEXT") {
    const font = await input.fontResolver(
      descriptor.fontToken,
      descriptor.weight,
    );
    const textbox = new fabric.Textbox(descriptor.measuredLines.join("\n"), {
      width: descriptor.bounds.width,
      fontFamily: font.family,
      fontSize: descriptor.fontSize,
      fontWeight: descriptor.weight,
      lineHeight: descriptor.lineHeight,
      charSpacing: (descriptor.letterSpacing / descriptor.fontSize) * 1_000,
      textAlign: descriptor.alignment,
      fill: descriptor.fill,
      editable: false,
      splitByGrapheme: false,
      originX: "center",
      originY: "top",
      left: 0,
      top:
        -descriptor.bounds.height / 2 +
        (descriptor.verticalAlignment === "center"
          ? (descriptor.bounds.height - descriptor.measuredHeight) / 2
          : descriptor.verticalAlignment === "bottom"
            ? descriptor.bounds.height - descriptor.measuredHeight
            : 0),
    });
    const boundary = new fabric.Rect({
      width: descriptor.bounds.width,
      height: descriptor.bounds.height,
      fill: descriptor.backgroundFill ?? "transparent",
      rx: descriptor.backgroundFill ? descriptor.bounds.height / 2 : 0,
      ry: descriptor.backgroundFill ? descriptor.bounds.height / 2 : 0,
      originX: "center",
      originY: "center",
      left: 0,
      top: 0,
    });
    const group = new fabric.Group([boundary, textbox], {
      width: descriptor.bounds.width,
      height: descriptor.bounds.height,
      originX: "left",
      originY: "top",
      subTargetCheck: false,
      interactive: false,
    });
    return applyReadonlyProperties(
      group,
      descriptor,
      input.directManipulation === true,
    );
  }
  if (descriptor.kind === "IMAGE") {
    const preview = await input.assetResolver(descriptor.assetId);
    const image = await fabric.FabricImage.fromURL(preview.url, {
      crossOrigin: "anonymous",
    });
    const crop = normalizedCropToSourceRectangle({
      sourceWidth: preview.width,
      sourceHeight: preview.height,
      crop: descriptor.crop,
    });
    image.set({
      cropX: crop.left,
      cropY: crop.top,
      width: crop.width,
      height: crop.height,
      originX: "center",
      originY: "center",
      left: 0,
      top: 0,
    });
    if (descriptor.fit === "CONTAIN") {
      const scale = containScale({
        sourceWidth: crop.width,
        sourceHeight: crop.height,
        targetWidth: descriptor.bounds.width,
        targetHeight: descriptor.bounds.height,
      });
      image.set({ scaleX: scale, scaleY: scale });
    } else {
      image.set({
        scaleX: descriptor.bounds.width / crop.width,
        scaleY: descriptor.bounds.height / crop.height,
      });
    }
    const boundary = new fabric.Rect({
      width: descriptor.bounds.width,
      height: descriptor.bounds.height,
      fill: "transparent",
      originX: "center",
      originY: "center",
      left: 0,
      top: 0,
    });
    const group = new fabric.Group([boundary, image], {
      width: descriptor.bounds.width,
      height: descriptor.bounds.height,
      originX: "left",
      originY: "top",
      subTargetCheck: false,
      interactive: false,
    });
    group.clipPath = clipPathFor(fabric, descriptor);
    return applyReadonlyProperties(
      group,
      descriptor,
      input.directManipulation === true,
    );
  }
  if (descriptor.kind === "SHAPE") {
    if (descriptor.renderVariant === "PEDESTAL_DECORATION") {
      const boundary = new fabric.Rect({
        width: descriptor.bounds.width,
        height: descriptor.bounds.height,
        fill: "transparent",
        originX: "left",
        originY: "top",
      });
      const ellipse = new fabric.Ellipse({
        left: descriptor.bounds.width * 0.5,
        top: descriptor.bounds.height * 0.77,
        rx: descriptor.bounds.width * 0.32,
        ry: descriptor.bounds.height * 0.08,
        originX: "center",
        originY: "center",
        fill: descriptor.fill,
        opacity: 0.24,
      });
      const line = new fabric.Line(
        [
          descriptor.bounds.width * 0.18,
          descriptor.bounds.height * 0.81,
          descriptor.bounds.width * 0.82,
          descriptor.bounds.height * 0.81,
        ],
        {
          stroke: descriptor.stroke,
          strokeWidth: descriptor.strokeWidth,
          opacity: 0.55,
        },
      );
      const group = new fabric.Group([boundary, ellipse, line], {
        width: descriptor.bounds.width,
        height: descriptor.bounds.height,
        originX: "left",
        originY: "top",
        subTargetCheck: false,
        interactive: false,
      });
      return applyReadonlyProperties(
        group,
        descriptor,
        input.directManipulation === true,
      );
    }
    const common = {
      width: descriptor.bounds.width,
      height: descriptor.bounds.height,
      fill: descriptor.fill ?? "transparent",
      stroke: descriptor.stroke,
      strokeWidth: descriptor.strokeWidth,
      originX: "left" as const,
      originY: "top" as const,
    };
    const shape =
      descriptor.shapeType === "ELLIPSE"
        ? new fabric.Ellipse({
            ...common,
            rx: descriptor.bounds.width / 2,
            ry: descriptor.bounds.height / 2,
          })
        : descriptor.shapeType === "LINE"
          ? new fabric.Line(
              [0, 0, descriptor.bounds.width, descriptor.bounds.height],
              common,
            )
          : new fabric.Rect({
              ...common,
              rx: descriptor.cornerRadius,
              ry: descriptor.cornerRadius,
            });
    return applyReadonlyProperties(
      shape,
      descriptor,
      input.directManipulation === true,
    );
  }
  const groupBoundary = new fabric.Rect({
    width: descriptor.bounds.width,
    height: descriptor.bounds.height,
    fill: "transparent",
    stroke: "transparent",
    originX: "left",
    originY: "top",
  });
  return applyReadonlyProperties(
    groupBoundary,
    descriptor,
    input.directManipulation === true,
  );
}
