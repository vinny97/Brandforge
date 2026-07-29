import "server-only";

import { randomUUID } from "node:crypto";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type {
  AiImageActualCost,
  AiImageGenerationRequest,
  AiImageGenerationResult,
  AiImageProvider,
} from "../contracts";
import {
  RiverflowProviderError,
  riverflowError,
  type RiverflowProviderErrorCode,
} from "../errors";
import { createRiverflowOpenRouterProvider } from "../providers/riverflow-openrouter-provider";
import { getRiverflowServerConfig } from "../riverflow-config";
import { createSupabaseRiverflowReferencePreparer } from "./supabase-reference-preparer";
import {
  hashRiverflowPrompt,
  persistentCostFields,
  requireAiImageGenerationTransition,
  type AiImageGenerationRecord,
  type AiImageGenerationStatus,
} from "./generation-record";
import {
  SupabaseRiverflowOutputStorage,
  type RiverflowOutputStorage,
} from "./output-storage";

export type RiverflowGenerationForWorker = AiImageGenerationRecord & {
  prompt: string;
};

export interface RiverflowWorkerRepository {
  load(
    generationId: string,
    jobId: string,
  ): Promise<RiverflowGenerationForWorker>;
  transition(
    generationId: string,
    from: AiImageGenerationStatus,
    to: AiImageGenerationStatus,
  ): Promise<void>;
  persistProviderResult(
    generationId: string,
    input: {
      providerRequestId?: string;
      actualCost?: AiImageActualCost;
      warnings: string[];
    },
  ): Promise<void>;
  cancellationRequested(generationId: string): Promise<boolean>;
  completeWithAsset(input: {
    generation: RiverflowGenerationForWorker;
    workerId: string;
    assetId: string;
    bucket: string;
    path: string;
    output: AiImageGenerationResult["outputs"][number];
  }): Promise<string>;
  fail(input: {
    generationId: string;
    jobId: string;
    workerId: string;
    code: string;
    safeMessage: string;
    retryable: boolean;
  }): Promise<void>;
}

export type RiverflowJobLogger = (
  event: string,
  metadata: Record<string, unknown>,
) => void;

export type RiverflowJobProcessorDependencies = {
  repository: RiverflowWorkerRepository;
  storage: RiverflowOutputStorage;
  providerFor(
    generation: RiverflowGenerationForWorker,
  ): Pick<AiImageProvider, "generate">;
  heartbeat?(): Promise<void>;
  randomId?: () => string;
  now?: () => number;
  log?: RiverflowJobLogger;
};

export class RiverflowJobExecutionError extends Error {
  constructor(
    public readonly code: RiverflowProviderErrorCode,
    message: string,
    public readonly retryable: boolean,
    public readonly providerRequestId?: string,
  ) {
    super(message);
    this.name = "RiverflowJobExecutionError";
  }
}

function providerRequest(generation: RiverflowGenerationForWorker) {
  const request: AiImageGenerationRequest = {
    model: generation.model,
    prompt: generation.prompt,
    candidateCount: 1,
    resolution: generation.requestedResolution,
    size: generation.requestedSize,
    aspectRatio: generation.requestedAspectRatio,
    outputFormat: generation.requestedOutputFormat,
    background: generation.background,
    quality: generation.quality,
    stream: generation.stream,
    referenceAssets: generation.references,
    providerOptions: generation.providerOptions,
    idempotencyKey: generation.idempotencyKey,
    metadata: { promptVersion: generation.promptVersion },
  };
  return request;
}

function normalizeExecutionError(
  error: unknown,
  phase:
    | "VALIDATING"
    | "PROVIDER"
    | "PERSISTING_PROVIDER_RESULT"
    | "STORING"
    | "COMPLETING",
) {
  if (error instanceof RiverflowJobExecutionError) return error;
  if (error instanceof RiverflowProviderError) {
    if (
      [
        "REFERENCE_ASSET_NOT_FOUND",
        "REFERENCE_ASSET_NOT_APPROVED",
        "REFERENCE_ASSET_NOT_READY",
        "REFERENCE_ASSET_DO_NOT_USE",
        "REFERENCE_ASSET_CROSS_TENANT",
      ].includes(error.code)
    )
      return new RiverflowJobExecutionError(
        "REFERENCE_ASSET_STATE_CHANGED",
        "A reference asset changed after this generation was queued.",
        false,
      );
    if (phase === "PROVIDER" && ["OPENROUTER_TIMEOUT"].includes(error.code))
      return new RiverflowJobExecutionError(
        "OPENROUTER_RESULT_STATE_UNKNOWN",
        "OpenRouter may have accepted the paid request; automatic resubmission is disabled.",
        false,
        error.details.providerRequestId,
      );
    if (phase === "STORING")
      return new RiverflowJobExecutionError(
        "OUTPUT_STORAGE_FAILED",
        "The generated output could not be stored safely.",
        false,
        error.details.providerRequestId,
      );
    return new RiverflowJobExecutionError(
      error.code,
      error.message,
      error.details.retryable,
      error.details.providerRequestId,
    );
  }
  if (phase === "PERSISTING_PROVIDER_RESULT" || phase === "COMPLETING")
    return new RiverflowJobExecutionError(
      "OPENROUTER_RESULT_STATE_UNKNOWN",
      "The provider completed, but BrandForge could not safely confirm the durable result.",
      false,
    );
  if (phase === "STORING")
    return new RiverflowJobExecutionError(
      "OUTPUT_STORAGE_FAILED",
      "The generated output could not be stored safely.",
      false,
    );
  return new RiverflowJobExecutionError(
    "DATABASE_PERSISTENCE_FAILED",
    "The Riverflow generation could not be processed safely.",
    true,
  );
}

function safeEventMetadata(
  generation: RiverflowGenerationForWorker,
  extra: Record<string, unknown> = {},
) {
  return {
    generationId: generation.id,
    jobId: generation.generationJobId,
    workspaceId: generation.workspaceId,
    brandId: generation.brandId,
    model: generation.model,
    referenceCount: generation.references.length,
    retryCount: generation.retryCount,
    ...extra,
  };
}

export async function processRiverflowGenerationJob(
  input: { generationId: string; jobId: string; workerId: string },
  dependencies: RiverflowJobProcessorDependencies,
) {
  const startedAt = (dependencies.now ?? Date.now)();
  const generation = await dependencies.repository.load(
    input.generationId,
    input.jobId,
  );
  dependencies.log?.(
    "riverflow_job_claimed",
    safeEventMetadata(generation, { status: generation.status }),
  );
  if (generation.status === "COMPLETED" && generation.outputAssetId) {
    dependencies.log?.(
      "riverflow_idempotent_reuse",
      safeEventMetadata(generation, { status: generation.status }),
    );
    return {
      generationId: generation.id,
      outputAssetId: generation.outputAssetId,
      idempotentlyReused: true,
    };
  }
  if (generation.status === "CANCELLED")
    throw new RiverflowJobExecutionError(
      "RIVERFLOW_GENERATION_CANCELLED",
      "The Riverflow generation was cancelled.",
      false,
    );
  if (hashRiverflowPrompt(generation.prompt) !== generation.promptHash)
    throw new RiverflowJobExecutionError(
      "DATABASE_PERSISTENCE_FAILED",
      "The protected Riverflow prompt failed its integrity check.",
      false,
    );
  if (["SUBMITTING", "GENERATING"].includes(generation.status))
    throw new RiverflowJobExecutionError(
      "OPENROUTER_RESULT_STATE_UNKNOWN",
      "A previous worker may have submitted this paid request; automatic resubmission is disabled.",
      false,
      generation.providerRequestId,
    );
  if (["DECODING", "STORING"].includes(generation.status))
    throw new RiverflowJobExecutionError(
      "OUTPUT_STORAGE_FAILED",
      "Generated bytes were lost before durable storage completed; provider resubmission is disabled.",
      false,
      generation.providerRequestId,
    );

  let phase:
    | "VALIDATING"
    | "PROVIDER"
    | "PERSISTING_PROVIDER_RESULT"
    | "STORING"
    | "COMPLETING" = "VALIDATING";
  try {
    requireAiImageGenerationTransition(generation.status, "VALIDATING");
    await dependencies.repository.transition(
      generation.id,
      generation.status,
      "VALIDATING",
    );
    generation.status = "VALIDATING";
    dependencies.log?.(
      "riverflow_validation_started",
      safeEventMetadata(generation),
    );
    await dependencies.heartbeat?.();

    await dependencies.repository.transition(
      generation.id,
      "VALIDATING",
      "SUBMITTING",
    );
    generation.status = "SUBMITTING";
    dependencies.log?.(
      "riverflow_provider_submitted",
      safeEventMetadata(generation),
    );
    await dependencies.repository.transition(
      generation.id,
      "SUBMITTING",
      "GENERATING",
    );
    generation.status = "GENERATING";
    phase = "PROVIDER";
    const result = await dependencies
      .providerFor(generation)
      .generate(providerRequest(generation));
    await dependencies.heartbeat?.();

    phase = "PERSISTING_PROVIDER_RESULT";
    const warnings = Array.isArray(result.metadata?.warnings)
      ? (result.metadata?.warnings as Array<{ code?: unknown }>)
          .map((warning) => String(warning.code ?? ""))
          .filter(Boolean)
      : [];
    await dependencies.repository.persistProviderResult(generation.id, {
      providerRequestId: result.providerRequestId,
      actualCost: result.actualCost,
      warnings,
    });
    generation.providerRequestId = result.providerRequestId;
    dependencies.log?.(
      "riverflow_provider_completed",
      safeEventMetadata(generation, {
        providerRequestId: result.providerRequestId,
        actualProviderCost: result.actualCost?.amount,
        duration: result.durationMs,
      }),
    );
    if (await dependencies.repository.cancellationRequested(generation.id))
      throw new RiverflowJobExecutionError(
        "RIVERFLOW_GENERATION_CANCELLED",
        "The Riverflow generation was cancelled after provider submission.",
        false,
        result.providerRequestId,
      );

    if (result.outputs.length !== 1)
      throw riverflowError(
        "OUTPUT_MISSING",
        "Riverflow returned an unexpected number of image candidates.",
      );
    await dependencies.repository.transition(
      generation.id,
      "GENERATING",
      "DECODING",
    );
    generation.status = "DECODING";
    const output = result.outputs[0];
    dependencies.log?.(
      "riverflow_output_decoded",
      safeEventMetadata(generation, {
        outputDimensions: `${output.width}x${output.height}`,
      }),
    );

    await dependencies.repository.transition(
      generation.id,
      "DECODING",
      "STORING",
    );
    generation.status = "STORING";
    phase = "STORING";
    const stored = await dependencies.storage.store({
      workspaceId: generation.workspaceId,
      brandId: generation.brandId,
      generationId: generation.id,
      candidateIndex: generation.candidateIndex,
      bytes: output.bytes,
      mimeType: output.mimeType,
    });
    dependencies.log?.(
      "riverflow_output_stored",
      safeEventMetadata(generation, {
        outputDimensions: `${output.width}x${output.height}`,
      }),
    );

    phase = "COMPLETING";
    const outputAssetId = await dependencies.repository.completeWithAsset({
      generation,
      workerId: input.workerId,
      assetId: (dependencies.randomId ?? randomUUID)(),
      bucket: stored.bucket,
      path: stored.path,
      output,
    });
    generation.status = "COMPLETED";
    dependencies.log?.(
      "riverflow_asset_created",
      safeEventMetadata(generation, { outputAssetId }),
    );
    dependencies.log?.(
      "riverflow_generation_completed",
      safeEventMetadata(generation, {
        outputAssetId,
        duration: Math.max(0, (dependencies.now ?? Date.now)() - startedAt),
      }),
    );
    return {
      generationId: generation.id,
      outputAssetId,
      providerRequestId: result.providerRequestId,
      actualProviderCost: result.actualCost?.amount ?? null,
      idempotentlyReused: false,
    };
  } catch (error) {
    throw normalizeExecutionError(error, phase);
  }
}

function rowToWorkerGeneration(
  row: Record<string, unknown>,
): RiverflowGenerationForWorker {
  const ids = Array.isArray(row.reference_asset_ids)
    ? row.reference_asset_ids.map(String)
    : [];
  const roles = Array.isArray(row.reference_roles)
    ? row.reference_roles.map(String)
    : [];
  const orders = Array.isArray(row.reference_orders)
    ? row.reference_orders.map(Number)
    : [];
  const promptRelation = row.ai_image_generation_prompts;
  const promptRow = Array.isArray(promptRelation)
    ? promptRelation[0]
    : promptRelation;
  const prompt =
    promptRow && typeof promptRow === "object"
      ? String((promptRow as Record<string, unknown>).prompt_text ?? "")
      : "";
  if (!prompt) throw new Error("AI_IMAGE_PROMPT_NOT_FOUND");
  const requestMetadata =
    row.sanitized_request_metadata &&
    typeof row.sanitized_request_metadata === "object" &&
    !Array.isArray(row.sanitized_request_metadata)
      ? (row.sanitized_request_metadata as Record<string, unknown>)
      : {};
  return {
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    brandId: String(row.brand_id),
    internalTestWorkspaceId: String(row.internal_test_workspace_id),
    internalTestSessionId:
      typeof row.internal_test_session_id === "string"
        ? row.internal_test_session_id
        : null,
    internalTestAttemptId:
      typeof row.internal_test_attempt_id === "string"
        ? row.internal_test_attempt_id
        : null,
    generationJobId: String(row.generation_job_id),
    provider: "openrouter",
    model: String(row.model) as RiverflowGenerationForWorker["model"],
    modelAlias:
      typeof row.model_alias === "string"
        ? (row.model_alias as RiverflowGenerationForWorker["modelAlias"])
        : null,
    promptVersion: String(row.prompt_version),
    promptHash: String(row.prompt_hash),
    prompt,
    requestType: String(
      row.request_type,
    ) as RiverflowGenerationForWorker["requestType"],
    status: String(row.status) as AiImageGenerationStatus,
    candidateIndex: Number(row.candidate_index),
    idempotencyKey: String(row.idempotency_key),
    references: ids.map((assetId, index) => ({
      assetId,
      role: roles[
        index
      ] as RiverflowGenerationForWorker["references"][number]["role"],
      order: orders[index],
    })),
    requestedResolution:
      typeof row.requested_resolution === "string"
        ? row.requested_resolution
        : undefined,
    requestedSize:
      typeof row.requested_size === "string" ? row.requested_size : undefined,
    requestedAspectRatio:
      typeof row.requested_aspect_ratio === "string"
        ? row.requested_aspect_ratio
        : undefined,
    requestedOutputFormat:
      typeof row.requested_output_format === "string"
        ? (row.requested_output_format as RiverflowGenerationForWorker["requestedOutputFormat"])
        : undefined,
    background:
      typeof requestMetadata.background === "string"
        ? (requestMetadata.background as RiverflowGenerationForWorker["background"])
        : undefined,
    quality:
      typeof requestMetadata.quality === "string"
        ? (requestMetadata.quality as RiverflowGenerationForWorker["quality"])
        : undefined,
    stream:
      typeof requestMetadata.stream === "boolean"
        ? requestMetadata.stream
        : undefined,
    providerOptions:
      row.provider_options &&
      typeof row.provider_options === "object" &&
      !Array.isArray(row.provider_options)
        ? (row.provider_options as Record<string, Record<string, unknown>>)
        : {},
    providerRequestId:
      typeof row.provider_request_id === "string"
        ? row.provider_request_id
        : undefined,
    actualProviderCost:
      row.actual_provider_cost === null ||
      row.actual_provider_cost === undefined
        ? null
        : Number(row.actual_provider_cost),
    costCurrency: row.cost_currency === "USD" ? "USD" : undefined,
    costIsFinal: row.cost_is_final === true,
    warningCodes: Array.isArray(row.warning_codes)
      ? row.warning_codes.map(String)
      : [],
    outputAssetId:
      typeof row.output_asset_id === "string" ? row.output_asset_id : undefined,
    retryCount: Number(row.retry_count ?? 0),
  };
}

export class SupabaseRiverflowWorkerRepository implements RiverflowWorkerRepository {
  constructor(private readonly database = createSupabaseAdminClient()) {}

  async load(generationId: string, jobId: string) {
    const { data, error } = await this.database
      .from("ai_image_generations")
      .select(
        "*,ai_image_generation_prompts(prompt_text),internal_test_workspaces(status,billing_mode,publishing_disabled)",
      )
      .eq("id", generationId)
      .eq("generation_job_id", jobId)
      .single();
    if (error || !data)
      throw riverflowError(
        "DATABASE_PERSISTENCE_FAILED",
        "The Riverflow generation record could not be loaded.",
        { retryable: true },
      );
    const internalWorkspaceRelation = data.internal_test_workspaces;
    const internalWorkspace = Array.isArray(internalWorkspaceRelation)
      ? internalWorkspaceRelation[0]
      : internalWorkspaceRelation;
    if (
      !internalWorkspace ||
      internalWorkspace.status !== "ACTIVE" ||
      internalWorkspace.billing_mode !== "INTERNAL_TEST" ||
      internalWorkspace.publishing_disabled !== true
    )
      throw riverflowError(
        "RIVERFLOW_ADMIN_TESTING_DISABLED",
        "This Riverflow generation is not eligible for internal testing.",
      );
    return rowToWorkerGeneration(data);
  }

  async transition(
    generationId: string,
    from: AiImageGenerationStatus,
    to: AiImageGenerationStatus,
  ) {
    requireAiImageGenerationTransition(from, to);
    const timestamps =
      to === "VALIDATING" ? { started_at: new Date().toISOString() } : {};
    const { data, error } = await this.database
      .from("ai_image_generations")
      .update({ status: to, ...timestamps })
      .eq("id", generationId)
      .eq("status", from)
      .select("id")
      .maybeSingle();
    if (error || !data)
      throw riverflowError(
        "DATABASE_PERSISTENCE_FAILED",
        "The Riverflow generation state could not be persisted.",
        { retryable: true },
      );
  }

  async persistProviderResult(
    generationId: string,
    input: {
      providerRequestId?: string;
      actualCost?: AiImageActualCost;
      warnings: string[];
    },
  ) {
    const cost = persistentCostFields({
      amount: input.actualCost?.amount,
      currency: input.actualCost?.currency,
      isFinal: input.actualCost?.isFinal,
      outputCount: input.actualCost?.outputCount ?? 1,
      resolution: input.actualCost?.resolution,
      warningCodes: input.warnings,
    });
    const { data, error } = await this.database
      .from("ai_image_generations")
      .update({
        provider_request_id: input.providerRequestId ?? null,
        ...cost,
      })
      .eq("id", generationId)
      .eq("status", "GENERATING")
      .select("id")
      .maybeSingle();
    if (error || !data)
      throw riverflowError(
        "DATABASE_PERSISTENCE_FAILED",
        "Provider result metadata could not be persisted.",
        { retryable: false },
      );
  }

  async cancellationRequested(generationId: string) {
    const { data, error } = await this.database
      .from("ai_image_generations")
      .select("cancellation_requested_at,status")
      .eq("id", generationId)
      .single();
    if (error || !data)
      throw riverflowError(
        "DATABASE_PERSISTENCE_FAILED",
        "The Riverflow cancellation state could not be checked.",
        { retryable: false },
      );
    return (
      data.status === "CANCELLED" ||
      typeof data.cancellation_requested_at === "string"
    );
  }

  async completeWithAsset(input: {
    generation: RiverflowGenerationForWorker;
    workerId: string;
    assetId: string;
    bucket: string;
    path: string;
    output: AiImageGenerationResult["outputs"][number];
  }) {
    const { data, error } = await this.database.rpc(
      "complete_ai_image_generation",
      {
        p_generation_id: input.generation.id,
        p_worker: input.workerId,
        p_asset_id: input.assetId,
        p_storage_bucket: input.bucket,
        p_storage_path: input.path,
        p_mime_type: input.output.mimeType,
        p_width: input.output.width,
        p_height: input.output.height,
        p_file_size_bytes: input.output.bytes.byteLength,
        p_checksum: input.output.checksumSha256,
      },
    );
    if (error || !data)
      throw riverflowError(
        "DATABASE_PERSISTENCE_FAILED",
        "The generated asset could not be created safely.",
        { retryable: false },
      );
    return String(data);
  }

  async fail(input: {
    generationId: string;
    jobId: string;
    workerId: string;
    code: string;
    safeMessage: string;
    retryable: boolean;
  }) {
    const { error } = await this.database.rpc("fail_riverflow_generation_job", {
      p_generation_id: input.generationId,
      p_job_id: input.jobId,
      p_worker: input.workerId,
      p_code: input.code,
      p_safe_message: input.safeMessage,
      p_retryable: input.retryable,
    });
    if (error) throw error;
  }
}

export function createSupabaseRiverflowJobProcessorDependencies(input: {
  workerId: string;
  heartbeat(): Promise<void>;
  environment?: NodeJS.ProcessEnv | Record<string, string | undefined>;
}): RiverflowJobProcessorDependencies {
  const repository = new SupabaseRiverflowWorkerRepository();
  const config = getRiverflowServerConfig(input.environment);
  return {
    repository,
    storage: new SupabaseRiverflowOutputStorage(),
    providerFor(generation) {
      if (!config.features.provider)
        throw riverflowError(
          "RIVERFLOW_FEATURE_DISABLED",
          "Riverflow image generation is not enabled.",
        );
      if (!config.features.adminTesting)
        throw riverflowError(
          "RIVERFLOW_ADMIN_TESTING_DISABLED",
          "Riverflow internal testing is not enabled.",
        );
      return createRiverflowOpenRouterProvider({
        environment: input.environment,
        referencePreparer: createSupabaseRiverflowReferencePreparer({
          workspaceId: generation.workspaceId,
          brandId: generation.brandId,
        }),
      });
    },
    heartbeat: input.heartbeat,
    log(event, metadata) {
      console.info(event, metadata);
    },
  };
}

export async function failRiverflowGenerationJob(
  input: {
    generationId: string;
    jobId: string;
    workerId: string;
    error: unknown;
  },
  repository: RiverflowWorkerRepository,
  log?: RiverflowJobLogger,
) {
  const normalized =
    input.error instanceof RiverflowJobExecutionError
      ? input.error
      : normalizeExecutionError(input.error, "VALIDATING");
  await repository.fail({
    generationId: input.generationId,
    jobId: input.jobId,
    workerId: input.workerId,
    code: normalized.code,
    safeMessage: normalized.message,
    retryable: normalized.retryable,
  });
  const event =
    normalized.code === "OPENROUTER_RESULT_STATE_UNKNOWN"
      ? "riverflow_provider_state_unknown"
      : normalized.code === "RIVERFLOW_GENERATION_CANCELLED"
        ? "riverflow_generation_cancelled"
        : "riverflow_generation_failed";
  log?.(event, {
    generationId: input.generationId,
    jobId: input.jobId,
    failureCode: normalized.code,
  });
  return normalized;
}
