import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type {
  AiMediaGenerationStatus,
  AiMediaGenerationType,
  AiMediaModelKey,
  AiMediaProviderId,
} from "./types";

export type AiMediaGenerationRecord = {
  id: string;
  workspace_id: string;
  brand_id: string | null;
  user_id: string;
  generation_type: AiMediaGenerationType;
  provider: AiMediaProviderId;
  model_key: AiMediaModelKey;
  provider_model_id: string;
  requested_provider: AiMediaProviderId | null;
  fallback_used: boolean;
  fallback_reason: string | null;
  status: AiMediaGenerationStatus;
  progress_percent: number;
  prompt: string;
  optimized_prompt: string | null;
  aspect_ratio: string | null;
  quality: string | null;
  resolution: string | null;
  width: number | null;
  height: number | null;
  duration_seconds: number | null;
  retry_count: number;
  provider_request_id: string | null;
  provider_job_id: string | null;
  source_asset_id: string | null;
  output_asset_id: string | null;
  actual_provider_cost_usd: number;
  estimated_provider_cost_usd: number;
  cost_currency: string;
  cost_is_final: boolean;
  credits_charged: number;
  credits_refunded: number;
  credit_reservation_key: string | null;
  idempotency_key: string | null;
  latency_ms: number | null;
  error_code: string | null;
  error_message: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
};

export async function createGenerationRecord(input: {
  workspaceId: string;
  brandId?: string | null;
  userId: string;
  generationType: AiMediaGenerationType;
  provider: AiMediaProviderId;
  modelKey: AiMediaModelKey;
  providerModelId: string;
  requestedProvider?: AiMediaProviderId | null;
  prompt: string;
  optimizedPrompt?: string | null;
  aspectRatio?: string | null;
  quality?: string | null;
  resolution?: string | null;
  width?: number | null;
  height?: number | null;
  durationSeconds?: number | null;
  sourceAssetId?: string | null;
  estimatedProviderCostUsd: number;
  creditsCharged: number;
  creditReservationKey: string;
  idempotencyKey: string;
  metadata?: Record<string, unknown>;
}): Promise<AiMediaGenerationRecord> {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("ai_media_generations")
    .insert({
      workspace_id: input.workspaceId,
      brand_id: input.brandId ?? null,
      user_id: input.userId,
      generation_type: input.generationType,
      provider: input.provider,
      model_key: input.modelKey,
      provider_model_id: input.providerModelId,
      requested_provider: input.requestedProvider ?? input.provider,
      status: "PROCESSING",
      progress_percent: 10,
      prompt: input.prompt,
      optimized_prompt: input.optimizedPrompt ?? null,
      aspect_ratio: input.aspectRatio ?? null,
      quality: input.quality ?? null,
      resolution: input.resolution ?? null,
      width: input.width ?? null,
      height: input.height ?? null,
      duration_seconds: input.durationSeconds ?? null,
      source_asset_id: input.sourceAssetId ?? null,
      estimated_provider_cost_usd: Number(
        input.estimatedProviderCostUsd.toFixed(6),
      ),
      credits_charged: input.creditsCharged,
      credit_reservation_key: input.creditReservationKey,
      idempotency_key: input.idempotencyKey,
      metadata: input.metadata ?? {},
    })
    .select("*")
    .single();

  if (error || !data) {
    throw error ?? new Error("Failed to create AI media generation record.");
  }
  return data as AiMediaGenerationRecord;
}

export async function markGenerationSucceeded(input: {
  generationId: string;
  workspaceId: string;
  userId: string;
  generationType: AiMediaGenerationType;
  provider: AiMediaProviderId;
  modelKey: AiMediaModelKey;
  providerModelId: string;
  fallbackUsed: boolean;
  fallbackReason?: string | null;
  retryCount: number;
  providerRequestId?: string | null;
  providerJobId?: string | null;
  outputAssetId: string;
  width?: number | null;
  height?: number | null;
  resolution?: string | null;
  durationSeconds?: number | null;
  actualProviderCostUsd: number;
  costIsFinal: boolean;
  latencyMs?: number | null;
  metadata?: Record<string, unknown>;
}): Promise<AiMediaGenerationRecord> {
  const admin = createSupabaseAdminClient();
  const now = new Date().toISOString();
  const { data, error } = await admin
    .from("ai_media_generations")
    .update({
      provider: input.provider,
      provider_model_id: input.providerModelId,
      fallback_used: input.fallbackUsed,
      fallback_reason: input.fallbackReason ?? null,
      status: "SUCCEEDED",
      progress_percent: 100,
      retry_count: input.retryCount,
      provider_request_id: input.providerRequestId ?? null,
      provider_job_id: input.providerJobId ?? null,
      output_asset_id: input.outputAssetId,
      width: input.width ?? null,
      height: input.height ?? null,
      resolution: input.resolution ?? null,
      duration_seconds: input.durationSeconds ?? null,
      actual_provider_cost_usd: Number(input.actualProviderCostUsd.toFixed(6)),
      cost_is_final: input.costIsFinal,
      latency_ms: input.latencyMs ?? null,
      metadata: input.metadata ?? {},
      completed_at: now,
    })
    .eq("id", input.generationId)
    .select("*")
    .single();

  if (error || !data) {
    throw error ?? new Error("Failed to mark AI media generation succeeded.");
  }

  // Mirror into usage_events for backwards compatibility with existing workspace usage feeds
  await admin.from("usage_events").insert({
    workspace_id: input.workspaceId,
    user_id: input.userId,
    event_type: input.generationType,
    provider: input.provider,
    model: input.modelKey,
    quantity: 1,
    estimated_cost: Number(input.actualProviderCostUsd.toFixed(6)),
    metadata: {
      aiMediaGenerationId: input.generationId,
      providerModelId: input.providerModelId,
      fallbackUsed: input.fallbackUsed,
      costIsFinal: input.costIsFinal,
    },
  });

  return data as AiMediaGenerationRecord;
}

export async function markGenerationFailed(input: {
  generationId: string;
  retryCount: number;
  errorCode: string;
  errorMessage: string;
  creditsRefunded: number;
  actualProviderCostUsd?: number;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  const admin = createSupabaseAdminClient();
  await admin
    .from("ai_media_generations")
    .update({
      status: "FAILED",
      retry_count: input.retryCount,
      error_code: input.errorCode,
      error_message: input.errorMessage.slice(0, 500),
      credits_refunded: input.creditsRefunded,
      ...(typeof input.actualProviderCostUsd === "number"
        ? {
            actual_provider_cost_usd: Number(
              input.actualProviderCostUsd.toFixed(6),
            ),
          }
        : {}),
      ...(input.metadata ? { metadata: input.metadata } : {}),
      completed_at: new Date().toISOString(),
    })
    .eq("id", input.generationId);
}

export async function updateGenerationProgress(input: {
  generationId: string;
  status?: AiMediaGenerationStatus;
  progressPercent: number;
  providerJobId?: string;
  providerRequestId?: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  const admin = createSupabaseAdminClient();
  await admin
    .from("ai_media_generations")
    .update({
      ...(input.status ? { status: input.status } : {}),
      progress_percent: Math.max(0, Math.min(100, input.progressPercent)),
      ...(input.providerJobId ? { provider_job_id: input.providerJobId } : {}),
      ...(input.providerRequestId
        ? { provider_request_id: input.providerRequestId }
        : {}),
      ...(input.metadata ? { metadata: input.metadata } : {}),
    })
    .eq("id", input.generationId);
}
