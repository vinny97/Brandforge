import "server-only";

import { createHash } from "node:crypto";
import sharp from "sharp";

import {
  finalizeCredits,
  reserveCredits,
  reverseCredits,
} from "@/lib/billing/credits";

import type { MaskedImageEditProvider } from "./contracts";
import { classifyLocalizedImageEditSafety } from "./safety";
import {
  compositeLocalizedEdit,
  LocalizedImageEditError,
  validateLocalizedEditMask,
} from "./mask";
import { LOCALIZED_IMAGE_EDIT_MODEL } from "./providers";

export async function prepareLocalizedEditSource(input: {
  source: Uint8Array;
  mimeType: "image/png" | "image/jpeg" | "image/webp";
}) {
  const metadata = await sharp(input.source, {
    failOn: "error",
    limitInputPixels: 40_000_000,
  })
    .rotate()
    .metadata();
  if (
    !metadata.width ||
    !metadata.height ||
    metadata.width > 4000 ||
    metadata.height > 4000
  )
    throw new LocalizedImageEditError(
      "LOCALIZED_EDIT_SOURCE_MISMATCH",
      "This source image cannot be safely prepared for a localized edit.",
    );
  const bytes = await sharp(input.source, { failOn: "error" })
    .rotate()
    .removeAlpha()
    .png()
    .toBuffer();
  return {
    bytes,
    mimeType: "image/png" as const,
    width: metadata.width,
    height: metadata.height,
    checksum: createHash("sha256").update(bytes).digest("hex"),
  };
}

export function localizedEditIdempotencyKey(input: {
  projectId: string;
  sourceChecksum: string;
  maskChecksum: string;
  instruction: string;
}) {
  return `localized-edit-v1:${createHash("sha256")
    .update(
      [
        input.projectId,
        input.sourceChecksum,
        input.maskChecksum,
        input.instruction.trim().toLowerCase(),
      ].join(":"),
    )
    .digest("hex")}`;
}

export async function runControlledLocalizedImageEdit(input: {
  provider: MaskedImageEditProvider;
  workspaceId: string;
  brandId: string;
  projectId: string;
  userId: string;
  source: Uint8Array;
  sourceMimeType: "image/png" | "image/jpeg" | "image/webp";
  mask: Uint8Array;
  instruction: string;
  modelAlias?: string;
}) {
  const safety = classifyLocalizedImageEditSafety(input.instruction);
  if (safety.outcome === "BLOCKED_BUSINESS_EVIDENCE")
    throw new LocalizedImageEditError(
      "LOCALIZED_EDIT_OUTPUT_INVALID",
      safety.message,
    );
  const source = await prepareLocalizedEditSource({
    source: input.source,
    mimeType: input.sourceMimeType,
  });
  const mask = await validateLocalizedEditMask({
    mask: input.mask,
    sourceWidth: source.width,
    sourceHeight: source.height,
  });
  const modelAlias = input.modelAlias ?? LOCALIZED_IMAGE_EDIT_MODEL;
  const [capabilities, estimate] = await Promise.all([
    input.provider.getCapabilities(),
    input.provider.estimate({
      workspaceId: input.workspaceId,
      width: source.width,
      height: source.height,
      modelAlias,
    }),
  ]);
  if (
    !capabilities.supportsMask ||
    !capabilities.approvedForCustomerUse ||
    !capabilities.providerModelAllowlist.includes(modelAlias)
  )
    throw new LocalizedImageEditError(
      "LOCALIZED_EDIT_PROVIDER_UNAVAILABLE",
      "Localized image editing is awaiting an approved masked-edit benchmark.",
    );
  const idempotencyKey = localizedEditIdempotencyKey({
    projectId: input.projectId,
    sourceChecksum: source.checksum,
    maskChecksum: mask.checksum,
    instruction: input.instruction,
  });
  await reserveCredits({
    workspaceId: input.workspaceId,
    userId: input.userId,
    action: "LOCALIZED_IMAGE_EDIT",
    idempotencyKey,
    metadata: {
      projectId: input.projectId,
      brandId: input.brandId,
      sourceChecksum: source.checksum,
      maskChecksum: mask.checksum,
      provider: capabilities.provider,
      modelAlias,
    },
  });
  try {
    const raw = await input.provider.edit({
      source: source.bytes,
      sourceMimeType: source.mimeType,
      mask: mask.bytes,
      instruction: input.instruction.trim(),
      width: source.width,
      height: source.height,
      modelAlias,
      idempotencyKey,
      highFidelity: capabilities.supportsHighFidelity,
    });
    const rendered = await sharp(raw.bytes, { failOn: "error" }).metadata();
    if (!rendered.width || !rendered.height)
      throw new LocalizedImageEditError(
        "LOCALIZED_EDIT_OUTPUT_INVALID",
        "The edit provider returned an invalid image.",
      );
    const composite = await compositeLocalizedEdit({
      original: source.bytes,
      edited: raw.bytes,
      mask: mask.bytes,
      width: source.width,
      height: source.height,
    });
    await finalizeCredits(idempotencyKey);
    return {
      source,
      mask,
      raw,
      controlledOutput: composite.bytes,
      qa: {
        width: source.width,
        height: source.height,
        outsideMaskDifferencePixels: composite.outsideDifferencePixels,
        sourceChecksum: source.checksum,
        maskChecksum: mask.checksum,
        safety,
      },
      estimate,
      idempotencyKey,
    };
  } catch (error) {
    await reverseCredits(idempotencyKey, "Localized image edit failed.").catch(
      () => undefined,
    );
    throw error;
  }
}
