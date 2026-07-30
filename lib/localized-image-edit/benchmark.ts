import "server-only";

import sharp from "sharp";

import { compositeLocalizedEdit, validateLocalizedEditMask } from "./mask";
import type { MaskedImageEditProvider } from "./contracts";

export type MaskedEditBenchmarkResult = {
  provider: string;
  model: string;
  capability: Awaited<ReturnType<MaskedImageEditProvider["getCapabilities"]>>;
  latencyMs: number;
  outputDimensionsMatch: boolean;
  outsideMaskDifferencePixels: number;
  passed: boolean;
  blockers: string[];
};

export async function runMaskedEditBenchmark(input: {
  provider: MaskedImageEditProvider;
  source: Uint8Array;
  mask: Uint8Array;
  instruction: string;
  modelAlias: string;
}) {
  const sourceMetadata = await sharp(input.source).rotate().metadata();
  if (!sourceMetadata.width || !sourceMetadata.height)
    throw new Error("Benchmark source could not be decoded.");
  const [capability, validatedMask] = await Promise.all([
    input.provider.getCapabilities(),
    validateLocalizedEditMask({
      mask: input.mask,
      sourceWidth: sourceMetadata.width,
      sourceHeight: sourceMetadata.height,
    }),
  ]);
  const started = performance.now();
  const output = await input.provider.edit({
    source: input.source,
    sourceMimeType: "image/png",
    mask: validatedMask.bytes,
    instruction: input.instruction,
    width: sourceMetadata.width,
    height: sourceMetadata.height,
    modelAlias: input.modelAlias,
    idempotencyKey: "benchmark-only",
    highFidelity: true,
  });
  const composite = await compositeLocalizedEdit({
    original: input.source,
    edited: output.bytes,
    mask: validatedMask.bytes,
    width: sourceMetadata.width,
    height: sourceMetadata.height,
  });
  const blockers = [
    ...(!capability.supportsMask ? ["No true input-mask support."] : []),
    ...(!capability.preservesDimensions
      ? ["Provider does not natively preserve dimensions."]
      : []),
    ...(!capability.supportsHighFidelity
      ? ["Provider lacks high-fidelity support."]
      : []),
    ...(!capability.approvedForCustomerUse
      ? ["Internal benchmark approval is still required."]
      : []),
  ];
  return {
    provider: output.provider,
    model: output.model,
    capability,
    latencyMs: Math.round(performance.now() - started),
    outputDimensionsMatch:
      output.width === sourceMetadata.width &&
      output.height === sourceMetadata.height,
    outsideMaskDifferencePixels: composite.outsideDifferencePixels,
    passed:
      output.width === sourceMetadata.width &&
      output.height === sourceMetadata.height &&
      composite.outsideDifferencePixels === 0 &&
      blockers.length === 0,
    blockers,
  } satisfies MaskedEditBenchmarkResult;
}
