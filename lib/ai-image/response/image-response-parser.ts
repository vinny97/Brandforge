import "server-only";

import { createHash } from "node:crypto";
import sharp from "sharp";

import type { AiImageActualCost, AiImageGenerationOutput } from "../contracts";
import { riverflowError } from "../errors";
import type { RiverflowModel } from "../riverflow-models";

export const DEFAULT_MAX_PROVIDER_IMAGE_BYTES = 25 * 1024 * 1024;

export type ImageMetadataInspector = (
  bytes: Uint8Array,
) => Promise<{ width?: number; height?: number }>;

export type ParsedOpenRouterImageResponse = {
  outputs: AiImageGenerationOutput[];
  actualCost?: AiImageActualCost;
  warnings: Array<{ code: "PROVIDER_COST_UNAVAILABLE"; message: string }>;
  safeUsage?: {
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
    cost?: number;
  };
};

function strictBase64Decode(value: unknown, maximumBytes: number) {
  if (typeof value !== "string" || !value.length)
    throw riverflowError(
      "OUTPUT_MISSING",
      "The provider returned an image candidate without image data.",
    );
  const compact = value.replace(/\s/g, "");
  if (
    !compact.length ||
    compact.length % 4 !== 0 ||
    !/^[A-Za-z0-9+/]*={0,2}$/.test(compact)
  )
    throw riverflowError(
      "OUTPUT_DECODE_FAILED",
      "The provider returned malformed base64 image data.",
    );
  const estimatedBytes = Math.floor((compact.length * 3) / 4);
  if (estimatedBytes > maximumBytes)
    throw riverflowError(
      "OUTPUT_TOO_LARGE",
      "The provider output exceeded the maximum safe image size.",
    );
  const bytes = Buffer.from(compact, "base64");
  const normalizedInput = compact.replace(/=+$/, "");
  const normalizedOutput = bytes.toString("base64").replace(/=+$/, "");
  if (!bytes.length || normalizedInput !== normalizedOutput)
    throw riverflowError(
      "OUTPUT_DECODE_FAILED",
      "The provider returned malformed base64 image data.",
    );
  if (bytes.byteLength > maximumBytes)
    throw riverflowError(
      "OUTPUT_TOO_LARGE",
      "The provider output exceeded the maximum safe image size.",
    );
  return bytes;
}

function detectMimeType(
  bytes: Uint8Array,
): AiImageGenerationOutput["mimeType"] {
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  )
    return "image/png";
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  )
    return "image/jpeg";
  if (
    bytes.length >= 12 &&
    Buffer.from(bytes.subarray(0, 4)).toString("ascii") === "RIFF" &&
    Buffer.from(bytes.subarray(8, 12)).toString("ascii") === "WEBP"
  )
    return "image/webp";
  throw riverflowError(
    "OUTPUT_INVALID_MIME",
    "The provider returned an unsupported image format.",
  );
}

function finiteNonNegativeNumber(value: unknown) {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : undefined;
}

function safeUsage(payload: Record<string, unknown>) {
  if (!payload.usage || typeof payload.usage !== "object") return undefined;
  const usage = payload.usage as Record<string, unknown>;
  const normalized = {
    promptTokens: finiteNonNegativeNumber(usage.prompt_tokens),
    completionTokens: finiteNonNegativeNumber(usage.completion_tokens),
    totalTokens: finiteNonNegativeNumber(usage.total_tokens),
    cost: finiteNonNegativeNumber(usage.cost),
  };
  return Object.values(normalized).some((value) => value !== undefined)
    ? normalized
    : undefined;
}

export async function parseOpenRouterImageResponse(
  payload: unknown,
  input: {
    model: RiverflowModel;
    resolution?: string;
    maximumOutputBytes?: number;
    inspectImage?: ImageMetadataInspector;
  },
): Promise<ParsedOpenRouterImageResponse> {
  if (!payload || typeof payload !== "object")
    throw riverflowError(
      "OUTPUT_MISSING",
      "The provider returned no image response.",
    );
  const root = payload as Record<string, unknown>;
  if (!Array.isArray(root.data) || !root.data.length)
    throw riverflowError(
      "OUTPUT_MISSING",
      "The provider returned no image candidates.",
    );
  const maximumBytes =
    input.maximumOutputBytes ?? DEFAULT_MAX_PROVIDER_IMAGE_BYTES;
  const inspect =
    input.inspectImage ??
    (async (bytes: Uint8Array) => {
      const metadata = await sharp(bytes).metadata();
      return { width: metadata.width, height: metadata.height };
    });
  const outputs: AiImageGenerationOutput[] = [];
  for (const candidate of root.data) {
    if (!candidate || typeof candidate !== "object")
      throw riverflowError(
        "OUTPUT_MISSING",
        "The provider returned an invalid image candidate.",
      );
    const bytes = strictBase64Decode(
      (candidate as Record<string, unknown>).b64_json,
      maximumBytes,
    );
    const mimeType = detectMimeType(bytes);
    let metadata: Awaited<ReturnType<ImageMetadataInspector>>;
    try {
      metadata = await inspect(bytes);
    } catch {
      throw riverflowError(
        "OUTPUT_INVALID_DIMENSIONS",
        "The provider returned image bytes that could not be inspected.",
      );
    }
    if (
      !metadata.width ||
      !metadata.height ||
      !Number.isInteger(metadata.width) ||
      !Number.isInteger(metadata.height) ||
      metadata.width <= 0 ||
      metadata.height <= 0
    )
      throw riverflowError(
        "OUTPUT_INVALID_DIMENSIONS",
        "The provider returned invalid image dimensions.",
      );
    outputs.push({
      bytes,
      mimeType,
      width: metadata.width,
      height: metadata.height,
      checksumSha256: createHash("sha256").update(bytes).digest("hex"),
    });
  }

  const usage = safeUsage(root);
  const actualCost =
    usage?.cost !== undefined
      ? {
          kind: "ACTUAL" as const,
          amount: usage.cost,
          currency: "USD",
          pricingSource: "PROVIDER_USAGE" as const,
          pricingLines: [],
          isFinal: true as const,
          model: input.model,
          resolution: input.resolution,
          outputCount: outputs.length,
        }
      : undefined;
  return {
    outputs,
    actualCost,
    warnings: actualCost
      ? []
      : [
          {
            code: "PROVIDER_COST_UNAVAILABLE",
            message: "OpenRouter did not return a finalized provider cost.",
          },
        ],
    safeUsage: usage,
  };
}
