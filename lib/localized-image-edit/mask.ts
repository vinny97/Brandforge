import "server-only";

import { createHash } from "node:crypto";
import sharp from "sharp";

export const MAX_MASK_BYTES = 4 * 1024 * 1024;
export const MIN_MASK_COVERAGE = 0.001;
export const MAX_MASK_COVERAGE = 0.6;

export class LocalizedImageEditError extends Error {
  constructor(
    readonly code:
      | "LOCALIZED_EDIT_MASK_INVALID"
      | "LOCALIZED_EDIT_MASK_EMPTY"
      | "LOCALIZED_EDIT_MASK_TOO_LARGE"
      | "LOCALIZED_EDIT_SOURCE_MISMATCH"
      | "LOCALIZED_EDIT_OUTPUT_INVALID"
      | "LOCALIZED_EDIT_OUTSIDE_MASK_CHANGED"
      | "LOCALIZED_EDIT_PROVIDER_UNAVAILABLE",
    message: string,
  ) {
    super(message);
  }
}

export type ValidatedMask = {
  bytes: Buffer;
  width: number;
  height: number;
  coverage: number;
  checksum: string;
};

async function alphaMask(input: Uint8Array) {
  const image = sharp(input, { failOn: "error", limitInputPixels: 40_000_000 });
  const metadata = await image.metadata();
  if (!metadata.width || !metadata.height || metadata.format !== "png")
    throw new LocalizedImageEditError(
      "LOCALIZED_EDIT_MASK_INVALID",
      "Use a PNG mask with valid dimensions.",
    );
  const rgba = await image.ensureAlpha().raw().toBuffer();
  let alphaHasSignal = false;
  for (let index = 3; index < rgba.length; index += 4)
    if (rgba[index] !== 255) {
      alphaHasSignal = true;
      break;
    }
  const channel = Buffer.alloc(metadata.width * metadata.height);
  for (let pixel = 0; pixel < channel.length; pixel += 1)
    channel[pixel] = alphaHasSignal
      ? rgba[pixel * 4 + 3]!
      : Math.round(
          rgba[pixel * 4]! * 0.2126 +
            rgba[pixel * 4 + 1]! * 0.7152 +
            rgba[pixel * 4 + 2]! * 0.0722,
        );
  return { channel, width: metadata.width, height: metadata.height };
}

export async function validateLocalizedEditMask(input: {
  mask: Uint8Array;
  sourceWidth: number;
  sourceHeight: number;
}) {
  if (!input.mask.byteLength || input.mask.byteLength > MAX_MASK_BYTES)
    throw new LocalizedImageEditError(
      "LOCALIZED_EDIT_MASK_TOO_LARGE",
      "The selected area is too large to use.",
    );
  const decoded = await alphaMask(input.mask);
  if (
    decoded.width !== input.sourceWidth ||
    decoded.height !== input.sourceHeight
  )
    throw new LocalizedImageEditError(
      "LOCALIZED_EDIT_SOURCE_MISMATCH",
      "The selected area must match the source image dimensions.",
    );
  const selected = decoded.channel.reduce(
    (count, value) => count + (value > 0 ? 1 : 0),
    0,
  );
  const coverage = selected / decoded.channel.length;
  if (!selected)
    throw new LocalizedImageEditError(
      "LOCALIZED_EDIT_MASK_EMPTY",
      "Mark the area you want to edit first.",
    );
  if (coverage < MIN_MASK_COVERAGE || coverage > MAX_MASK_COVERAGE)
    throw new LocalizedImageEditError(
      "LOCALIZED_EDIT_MASK_INVALID",
      "Select a smaller, more specific area to edit.",
    );
  const bytes = await sharp(decoded.channel, {
    raw: { width: decoded.width, height: decoded.height, channels: 1 },
  })
    .png()
    .toBuffer();
  return {
    bytes,
    width: decoded.width,
    height: decoded.height,
    coverage,
    checksum: createHash("sha256").update(bytes).digest("hex"),
  } satisfies ValidatedMask;
}

export async function compositeLocalizedEdit(input: {
  original: Uint8Array;
  edited: Uint8Array;
  mask: Uint8Array;
  width: number;
  height: number;
  featherPixels?: number;
}) {
  const [originalRaw, editedRaw, maskRaw] = await Promise.all([
    sharp(input.original)
      .rotate()
      .resize(input.width, input.height, { fit: "fill" })
      .removeAlpha()
      .raw()
      .toBuffer(),
    sharp(input.edited)
      .rotate()
      .resize(input.width, input.height, { fit: "fill" })
      .removeAlpha()
      .raw()
      .toBuffer(),
    sharp(input.mask)
      .resize(input.width, input.height, { fit: "fill" })
      .removeAlpha()
      .raw()
      .toBuffer(),
  ]);
  const alpha = input.featherPixels
    ? await sharp(maskRaw, {
        raw: { width: input.width, height: input.height, channels: 1 },
      })
        .blur(Math.min(2, Math.max(0.3, input.featherPixels)))
        .raw()
        .toBuffer()
    : maskRaw;
  const final = Buffer.alloc(originalRaw.length);
  let outsideDifferencePixels = 0;
  for (let pixel = 0; pixel < alpha.length; pixel += 1) {
    const opacity = alpha[pixel]! / 255;
    for (let channel = 0; channel < 3; channel += 1) {
      const index = pixel * 3 + channel;
      final[index] = Math.round(
        originalRaw[index]! * (1 - opacity) + editedRaw[index]! * opacity,
      );
      if (maskRaw[pixel] === 0 && final[index] !== originalRaw[index])
        outsideDifferencePixels += 1;
    }
  }
  if (outsideDifferencePixels)
    throw new LocalizedImageEditError(
      "LOCALIZED_EDIT_OUTSIDE_MASK_CHANGED",
      "The provider changed pixels outside the selected area.",
    );
  return {
    bytes: await sharp(final, {
      raw: { width: input.width, height: input.height, channels: 3 },
    })
      .png()
      .toBuffer(),
    outsideDifferencePixels,
  };
}
