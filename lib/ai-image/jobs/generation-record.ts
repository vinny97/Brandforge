import "server-only";

import { createHash } from "node:crypto";
import { z } from "zod";

import {
  AI_IMAGE_REFERENCE_ROLES,
  type AiImageGenerationRequest,
  type AiImageReferenceAsset,
} from "../contracts";
import {
  RIVERFLOW_MODEL_ALIASES,
  riverflowModelSchema,
  type RiverflowModelAlias,
} from "../riverflow-models";

export const AI_IMAGE_GENERATION_STATUSES = [
  "QUEUED",
  "VALIDATING",
  "SUBMITTING",
  "GENERATING",
  "DECODING",
  "STORING",
  "COMPLETED",
  "FAILED",
  "CANCELLED",
] as const;

export type AiImageGenerationStatus =
  (typeof AI_IMAGE_GENERATION_STATUSES)[number];

export type AiImageGenerationRecord = {
  id: string;
  workspaceId: string;
  brandId: string;
  internalTestWorkspaceId: string;
  internalTestSessionId: string | null;
  internalTestAttemptId: string | null;
  generationJobId: string;
  provider: "openrouter";
  model: z.infer<typeof riverflowModelSchema>;
  modelAlias: RiverflowModelAlias | null;
  promptVersion: string;
  promptHash: string;
  requestType: "TEXT_TO_IMAGE" | "IMAGE_TO_IMAGE";
  status: AiImageGenerationStatus;
  candidateIndex: number;
  idempotencyKey: string;
  references: AiImageReferenceAsset[];
  requestedResolution?: string;
  requestedSize?: string;
  requestedAspectRatio?: string;
  requestedOutputFormat?: "png" | "jpeg" | "webp";
  background?: "auto" | "transparent" | "opaque";
  quality?: "auto" | "low" | "medium" | "high";
  stream?: boolean;
  providerOptions: Record<string, Record<string, unknown>>;
  providerRequestId?: string;
  actualProviderCost?: number | null;
  costCurrency?: "USD";
  costIsFinal: boolean;
  warningCodes: string[];
  outputAssetId?: string;
  retryCount: number;
};

export type InternalRiverflowGenerationRequest = Omit<
  AiImageGenerationRequest,
  "idempotencyKey"
> & {
  workspaceId: string;
  brandId: string;
  internalTestWorkspaceId: string;
  internalTestSessionId?: string;
  internalTestAttemptId?: string;
  modelAlias?: RiverflowModelAlias;
  promptVersion: string;
  candidateIndex?: number;
  idempotencyVersion?: string;
  createdBy: string;
};

const uuidSchema = z.string().uuid();
const referenceSchema = z.object({
  assetId: uuidSchema,
  role: z.enum(AI_IMAGE_REFERENCE_ROLES),
  order: z.number().int().min(0).max(20),
});

export const internalRiverflowGenerationRequestSchema = z
  .object({
    workspaceId: uuidSchema,
    brandId: uuidSchema,
    internalTestWorkspaceId: uuidSchema,
    internalTestSessionId: uuidSchema.optional(),
    internalTestAttemptId: uuidSchema.optional(),
    model: riverflowModelSchema,
    modelAlias: z.enum(RIVERFLOW_MODEL_ALIASES).optional(),
    prompt: z.string().min(1).max(12_000),
    promptVersion: z.string().min(1).max(120),
    candidateCount: z.literal(1),
    candidateIndex: z.number().int().min(0).max(20).default(0),
    resolution: z.string().min(1).max(40).optional(),
    size: z.string().min(1).max(40).optional(),
    aspectRatio: z.string().min(1).max(40).optional(),
    outputFormat: z.enum(["png", "jpeg", "webp"]).optional(),
    background: z.enum(["auto", "transparent", "opaque"]).optional(),
    quality: z.enum(["auto", "low", "medium", "high"]).optional(),
    stream: z.boolean().optional(),
    referenceAssets: z.array(referenceSchema).max(20).default([]),
    providerOptions: z
      .record(z.string(), z.record(z.string(), z.unknown()))
      .default({}),
    metadata: z.record(z.string(), z.unknown()).optional(),
    idempotencyVersion: z.string().min(1).max(80).default("v1"),
    createdBy: uuidSchema,
  })
  .strict();

const ACTIVE_TRANSITIONS: Record<
  AiImageGenerationStatus,
  readonly AiImageGenerationStatus[]
> = {
  QUEUED: ["VALIDATING", "CANCELLED", "FAILED"],
  VALIDATING: ["SUBMITTING", "CANCELLED", "FAILED"],
  SUBMITTING: ["GENERATING", "FAILED", "CANCELLED"],
  GENERATING: ["DECODING", "FAILED", "CANCELLED"],
  DECODING: ["STORING", "FAILED", "CANCELLED"],
  STORING: ["COMPLETED", "FAILED", "CANCELLED"],
  COMPLETED: [],
  FAILED: ["QUEUED"],
  CANCELLED: [],
};

export function canTransitionAiImageGeneration(
  from: AiImageGenerationStatus,
  to: AiImageGenerationStatus,
) {
  return from === to || ACTIVE_TRANSITIONS[from].includes(to);
}

export function requireAiImageGenerationTransition(
  from: AiImageGenerationStatus,
  to: AiImageGenerationStatus,
) {
  if (!canTransitionAiImageGeneration(from, to))
    throw new Error(`INVALID_AI_IMAGE_GENERATION_TRANSITION:${from}->${to}`);
}

export function cancellationDisposition(status: AiImageGenerationStatus) {
  if (status === "QUEUED" || status === "VALIDATING")
    return { allowed: true, beforeProviderSubmission: true };
  if (["SUBMITTING", "GENERATING", "DECODING", "STORING"].includes(status))
    return { allowed: true, beforeProviderSubmission: false };
  return { allowed: false, beforeProviderSubmission: false };
}

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .filter(([, item]) => item !== undefined)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, item]) => [key, canonicalize(item)]),
    );
  }
  return value;
}

export function hashRiverflowPrompt(prompt: string) {
  return createHash("sha256").update(prompt, "utf8").digest("hex");
}

export function buildRiverflowIdempotencyKey(
  request: InternalRiverflowGenerationRequest,
) {
  const parsed = internalRiverflowGenerationRequestSchema.parse(request);
  const references = [...parsed.referenceAssets]
    .sort((left, right) => left.order - right.order)
    .map(({ assetId, role, order }) => ({ assetId, role, order }));
  const canonical = canonicalize({
    version: parsed.idempotencyVersion,
    workspaceId: parsed.workspaceId,
    brandId: parsed.brandId,
    internalTestWorkspaceId: parsed.internalTestWorkspaceId,
    internalTestSessionId: parsed.internalTestSessionId ?? null,
    internalTestAttemptId: parsed.internalTestAttemptId ?? null,
    model: parsed.model,
    modelAlias: parsed.modelAlias ?? null,
    promptVersion: parsed.promptVersion,
    promptHash: hashRiverflowPrompt(parsed.prompt),
    candidateIndex: parsed.candidateIndex,
    request: {
      candidateCount: parsed.candidateCount,
      resolution: parsed.resolution,
      size: parsed.size,
      aspectRatio: parsed.aspectRatio,
      outputFormat: parsed.outputFormat,
      background: parsed.background,
      quality: parsed.quality,
      stream: parsed.stream,
      providerOptions: parsed.providerOptions,
    },
    references,
  });
  return `riverflow:${createHash("sha256")
    .update(JSON.stringify(canonical), "utf8")
    .digest("hex")}`;
}

export function sanitizedRiverflowRequestMetadata(
  request: InternalRiverflowGenerationRequest,
) {
  const parsed = internalRiverflowGenerationRequestSchema.parse(request);
  return {
    promptVersion: parsed.promptVersion,
    promptCharacters: parsed.prompt.length,
    promptHash: hashRiverflowPrompt(parsed.prompt),
    candidateCount: parsed.candidateCount,
    candidateIndex: parsed.candidateIndex,
    referenceCount: parsed.referenceAssets.length,
    background: parsed.background,
    quality: parsed.quality,
    stream: parsed.stream,
  };
}

export function persistentCostFields(input: {
  amount?: number | null;
  currency?: string;
  isFinal?: boolean;
  outputCount: number;
  resolution?: string;
  warningCodes?: string[];
}) {
  const amount =
    typeof input.amount === "number" &&
    Number.isFinite(input.amount) &&
    input.amount >= 0
      ? input.amount
      : null;
  return {
    actual_provider_cost: amount,
    cost_currency: amount === null ? null : "USD",
    cost_is_final: amount !== null && input.isFinal === true,
    cost_output_count: input.outputCount,
    cost_resolution: input.resolution ?? null,
    cost_recorded_at: new Date().toISOString(),
    warning_codes:
      amount === null
        ? Array.from(
            new Set([
              ...(input.warningCodes ?? []),
              "PROVIDER_COST_UNAVAILABLE",
            ]),
          )
        : (input.warningCodes ?? []),
  };
}
