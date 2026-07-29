export type SourceCropRectangle = {
  left: number;
  top: number;
  width: number;
  height: number;
};

export function normalizedCropToSourceRectangle(input: {
  sourceWidth: number;
  sourceHeight: number;
  crop: { x: number; y: number; width: number; height: number };
}): SourceCropRectangle {
  const left = Math.min(
    input.sourceWidth - 1,
    Math.max(0, Math.round(input.crop.x * input.sourceWidth)),
  );
  const top = Math.min(
    input.sourceHeight - 1,
    Math.max(0, Math.round(input.crop.y * input.sourceHeight)),
  );
  return {
    left,
    top,
    width: Math.min(
      input.sourceWidth - left,
      Math.max(1, Math.round(input.crop.width * input.sourceWidth)),
    ),
    height: Math.min(
      input.sourceHeight - top,
      Math.max(1, Math.round(input.crop.height * input.sourceHeight)),
    ),
  };
}

export function containScale(input: {
  sourceWidth: number;
  sourceHeight: number;
  targetWidth: number;
  targetHeight: number;
}) {
  return Math.min(
    input.targetWidth / input.sourceWidth,
    input.targetHeight / input.sourceHeight,
  );
}
