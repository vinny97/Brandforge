import "server-only";

import { randomUUID } from "node:crypto";

import { requireInternalTestWorkspaceAccess } from "@/lib/internal-testing/access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { validateRiverflowImageRequest } from "../capability-validator";
import type {
  AiImageCostEstimate,
  AiImageProvider,
  AiImageReferenceAsset,
} from "../contracts";
import { riverflowError } from "../errors";
import { createRiverflowOpenRouterProvider } from "../providers/riverflow-openrouter-provider";
import { getRiverflowServerConfig } from "../riverflow-config";
import { createSupabaseRiverflowReferencePreparer } from "./supabase-reference-preparer";
import {
  buildRiverflowIdempotencyKey,
  hashRiverflowPrompt,
  internalRiverflowGenerationRequestSchema,
  sanitizedRiverflowRequestMetadata,
  type AiImageGenerationStatus,
  type InternalRiverflowGenerationRequest,
} from "./generation-record";

export type CreatedRiverflowGeneration = {
  generationId: string;
  jobId: string;
  status: AiImageGenerationStatus;
  outputAssetId?: string;
  idempotentlyReused: boolean;
};

export type EnqueueRiverflowGenerationRecord = {
  generationId: string;
  jobId: string;
  idempotencyKey: string;
  promptHash: string;
  request: ReturnType<typeof internalRiverflowGenerationRequestSchema.parse>;
  sanitizedMetadata: Record<string, unknown>;
  estimatedCost: AiImageCostEstimate;
};

export interface RiverflowGenerationRepository {
  findByIdempotencyKey(
    idempotencyKey: string,
  ): Promise<CreatedRiverflowGeneration | null>;
  enqueue(
    input: EnqueueRiverflowGenerationRecord,
  ): Promise<CreatedRiverflowGeneration>;
}

export type RiverflowGenerationCreationDependencies = {
  provider: Pick<AiImageProvider, "getCapabilities" | "estimateCost">;
  repository: RiverflowGenerationRepository;
  authorize(input: {
    userId: string;
    internalTestWorkspaceId: string;
  }): Promise<{
    workspaceId: string;
    brandId: string;
    status: string;
    publishingDisabled: boolean;
  }>;
  validateReferences(
    context: { workspaceId: string; brandId: string },
    references: readonly AiImageReferenceAsset[],
    maximumReferences: number,
  ): Promise<void>;
  flags: { provider: boolean; adminTesting: boolean };
  randomId?: () => string;
  log?(event: string, metadata: Record<string, unknown>): void;
};

function maximumReferences(
  capability:
    | { type: "range"; min: number; max: number }
    | { type: "enum"; values: readonly (string | number)[] }
    | { type: "boolean" }
    | undefined,
) {
  if (!capability) return 0;
  if (capability.type === "range") return capability.max;
  if (capability.type === "enum")
    return Math.max(
      0,
      ...capability.values
        .map(Number)
        .filter((value) => Number.isInteger(value) && value >= 0),
    );
  return 1;
}

export async function createRiverflowGeneration(
  request: InternalRiverflowGenerationRequest,
  dependencies: RiverflowGenerationCreationDependencies,
): Promise<CreatedRiverflowGeneration> {
  if (!dependencies.flags.provider)
    throw riverflowError(
      "RIVERFLOW_FEATURE_DISABLED",
      "Riverflow image generation is not enabled.",
    );
  if (!dependencies.flags.adminTesting)
    throw riverflowError(
      "RIVERFLOW_ADMIN_TESTING_DISABLED",
      "Riverflow internal testing is not enabled.",
    );
  const parsed = internalRiverflowGenerationRequestSchema.parse(request);
  const authorization = await dependencies.authorize({
    userId: parsed.createdBy,
    internalTestWorkspaceId: parsed.internalTestWorkspaceId,
  });
  if (
    authorization.workspaceId !== parsed.workspaceId ||
    authorization.brandId !== parsed.brandId ||
    authorization.status !== "ACTIVE" ||
    !authorization.publishingDisabled
  )
    throw riverflowError(
      "REFERENCE_ASSET_CROSS_TENANT",
      "The generation does not belong to the authorized test workspace.",
    );

  const idempotencyKey = buildRiverflowIdempotencyKey(parsed);
  const existing =
    await dependencies.repository.findByIdempotencyKey(idempotencyKey);
  if (existing) {
    dependencies.log?.("riverflow_idempotent_reuse", {
      generationId: existing.generationId,
      jobId: existing.jobId,
      workspaceId: parsed.workspaceId,
      brandId: parsed.brandId,
      model: parsed.model,
      status: existing.status,
    });
    return { ...existing, idempotentlyReused: true };
  }

  const capabilities = await dependencies.provider.getCapabilities(
    parsed.model,
  );
  const providerRequest = {
    model: parsed.model,
    prompt: parsed.prompt,
    candidateCount: parsed.candidateCount,
    resolution: parsed.resolution,
    size: parsed.size,
    aspectRatio: parsed.aspectRatio,
    outputFormat: parsed.outputFormat,
    background: parsed.background,
    quality: parsed.quality,
    stream: parsed.stream,
    referenceAssets: parsed.referenceAssets,
    providerOptions: parsed.providerOptions,
    idempotencyKey,
    metadata: { promptVersion: parsed.promptVersion },
  };
  validateRiverflowImageRequest(providerRequest, capabilities);
  await dependencies.validateReferences(
    { workspaceId: parsed.workspaceId, brandId: parsed.brandId },
    parsed.referenceAssets,
    maximumReferences(capabilities.referenceCount),
  );
  const estimatedCost =
    await dependencies.provider.estimateCost(providerRequest);
  const randomId = dependencies.randomId ?? randomUUID;
  const created = await dependencies.repository.enqueue({
    generationId: randomId(),
    jobId: randomId(),
    idempotencyKey,
    promptHash: hashRiverflowPrompt(parsed.prompt),
    request: parsed,
    sanitizedMetadata: sanitizedRiverflowRequestMetadata(parsed),
    estimatedCost,
  });
  dependencies.log?.("riverflow_job_created", {
    generationId: created.generationId,
    jobId: created.jobId,
    workspaceId: parsed.workspaceId,
    brandId: parsed.brandId,
    model: parsed.model,
    status: created.status,
    referenceCount: parsed.referenceAssets.length,
  });
  if (created.jobId) {
    try {
      const { dispatchGenerationJob } = await import(
        "@/lib/jobs/dispatch-generation-job"
      );
      await dispatchGenerationJob({
        jobId: created.jobId,
        jobType: "RIVERFLOW_IMAGE_GENERATION",
      });
    } catch {
      // Cloud Scheduler drain / embedded worker remains the fallback when dispatch is unavailable.
    }
  }
  return created;
}

function rowToCreated(
  row: Record<string, unknown>,
): CreatedRiverflowGeneration {
  return {
    generationId: String(row.id),
    jobId: String(row.generation_job_id),
    status: String(row.status) as AiImageGenerationStatus,
    outputAssetId:
      typeof row.output_asset_id === "string" ? row.output_asset_id : undefined,
    idempotentlyReused: false,
  };
}

export class SupabaseRiverflowGenerationRepository implements RiverflowGenerationRepository {
  constructor(private readonly database = createSupabaseAdminClient()) {}

  async findByIdempotencyKey(idempotencyKey: string) {
    const { data, error } = await this.database
      .from("ai_image_generations")
      .select("id,generation_job_id,status,output_asset_id")
      .eq("idempotency_key", idempotencyKey)
      .maybeSingle();
    if (error) throw error;
    return data ? rowToCreated(data) : null;
  }

  async enqueue(input: EnqueueRiverflowGenerationRecord) {
    const references = [...input.request.referenceAssets].sort(
      (left, right) => left.order - right.order,
    );
    const { data, error } = await this.database.rpc(
      "enqueue_ai_image_generation",
      {
        p_generation_id: input.generationId,
        p_job_id: input.jobId,
        p_workspace_id: input.request.workspaceId,
        p_brand_id: input.request.brandId,
        p_internal_test_workspace_id: input.request.internalTestWorkspaceId,
        p_internal_test_session_id: input.request.internalTestSessionId ?? null,
        p_internal_test_attempt_id: input.request.internalTestAttemptId ?? null,
        p_provider: "openrouter",
        p_model: input.request.model,
        p_model_alias: input.request.modelAlias ?? null,
        p_prompt_version: input.request.promptVersion,
        p_prompt_hash: input.promptHash,
        p_prompt_text: input.request.prompt,
        p_request_type: references.length ? "IMAGE_TO_IMAGE" : "TEXT_TO_IMAGE",
        p_candidate_index: input.request.candidateIndex,
        p_idempotency_key: input.idempotencyKey,
        p_reference_asset_ids: references.map((item) => item.assetId),
        p_reference_roles: references.map((item) => item.role),
        p_reference_orders: references.map((item) => item.order),
        p_sanitized_request_metadata: input.sanitizedMetadata,
        p_requested_resolution: input.request.resolution ?? null,
        p_requested_size: input.request.size ?? null,
        p_requested_aspect_ratio: input.request.aspectRatio ?? null,
        p_requested_output_format: input.request.outputFormat ?? null,
        p_provider_options: input.request.providerOptions,
        p_estimated_provider_cost: input.estimatedCost.amount,
        p_created_by: input.request.createdBy,
      },
    );
    if (error || !data)
      throw riverflowError(
        "DATABASE_PERSISTENCE_FAILED",
        "The Riverflow generation could not be queued.",
        { retryable: true },
      );
    const row = Array.isArray(data) ? data[0] : data;
    return rowToCreated(row as Record<string, unknown>);
  }
}

export function createSupabaseRiverflowGenerationDependencies(
  environment:
    | NodeJS.ProcessEnv
    | Record<string, string | undefined> = process.env,
): RiverflowGenerationCreationDependencies {
  const config = getRiverflowServerConfig(environment);
  const provider = createRiverflowOpenRouterProvider({ environment });
  return {
    provider,
    repository: new SupabaseRiverflowGenerationRepository(),
    flags: {
      provider: config.features.provider,
      adminTesting: config.features.adminTesting,
    },
    async authorize({ userId, internalTestWorkspaceId }) {
      const workspace = await requireInternalTestWorkspaceAccess(
        userId,
        internalTestWorkspaceId,
        { write: true },
      );
      return {
        workspaceId: workspace.workspace_id,
        brandId: workspace.brand_id,
        status: workspace.status,
        publishingDisabled: workspace.publishing_disabled,
      };
    },
    async validateReferences(context, references, maximum) {
      if (!references.length) return;
      await createSupabaseRiverflowReferencePreparer(context).prepare(
        references,
        maximum,
      );
    },
    log(event, metadata) {
      console.info(event, metadata);
    },
  };
}
