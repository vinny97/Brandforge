import "server-only";

import { randomUUID } from "node:crypto";
import { creditCost } from "@/lib/billing/credit-costs";
import {
  finalizeCredits,
  reserveCredits,
  reverseCredits,
} from "@/lib/billing/credits";
import { SupabaseAssetStorage } from "@/lib/storage/supabase";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  createGenerationRecord,
  markGenerationFailed,
  markGenerationSucceeded,
  updateGenerationProgress,
  type AiMediaGenerationRecord,
} from "./cost-tracker";
import { AiMediaProviderError } from "./errors";
import { VIDEO_GENERATION_MODELS } from "./models";
import { CentralAiMediaRouter } from "./router";
import type {
  VideoAspectRatio,
  VideoGenerationModelKey,
  VideoMode,
} from "./types";
import { buildOptimizedVideoPrompt } from "./video-prompt-optimizer";

export async function createAiMediaVideo(input: {
  workspaceId: string;
  brandId: string;
  userId: string;
  modelKey: VideoGenerationModelKey;
  mode: VideoMode;
  prompt: string;
  aspectRatio?: VideoAspectRatio;
  durationSeconds?: number;
  sourceAssetId?: string | null;
  brandName?: string;
  idempotencyKey?: string;
  router?: CentralAiMediaRouter;
}): Promise<{ generation: AiMediaGenerationRecord }> {
  const catalog = VIDEO_GENERATION_MODELS[input.modelKey];
  if (!catalog) {
    throw new AiMediaProviderError({
      code: "INVALID_REQUEST",
      message: `Unsupported video model: ${input.modelKey}`,
      retryable: false,
      fallbackEligible: false,
    });
  }

  if (!catalog.supportedModes.includes(input.mode)) {
    throw new AiMediaProviderError({
      code: "UNSUPPORTED_CAPABILITY",
      provider: catalog.provider,
      message: `${catalog.label} does not support ${input.mode}.`,
      retryable: false,
      fallbackEligible: false,
    });
  }

  const aspectRatio: VideoAspectRatio =
    input.aspectRatio && catalog.supportedAspectRatios.includes(input.aspectRatio)
      ? input.aspectRatio
      : catalog.supportedAspectRatios[0]!;

  const durationSeconds =
    input.durationSeconds &&
    catalog.supportedDurationsSeconds.includes(input.durationSeconds)
      ? input.durationSeconds
      : catalog.defaultDurationSeconds;

  const admin = createSupabaseAdminClient();
  const storage = new SupabaseAssetStorage();

  let sourceImageUrl: string | undefined;
  let sourceImageBase64: string | undefined;
  let sourceImageMimeType: string | undefined;

  if (input.mode === "image_to_video") {
    if (!input.sourceAssetId) {
      throw new AiMediaProviderError({
        code: "INVALID_REQUEST",
        message: "Select or upload a source image for image-to-video generation.",
        retryable: false,
        fallbackEligible: false,
      });
    }
    const { data: sourceAsset, error: assetErr } = await admin
      .from("assets")
      .select("id,storage_bucket,storage_path,mime_type")
      .eq("id", input.sourceAssetId)
      .eq("workspace_id", input.workspaceId)
      .single();
    if (assetErr || !sourceAsset) {
      throw new AiMediaProviderError({
        code: "INVALID_REQUEST",
        message: "Source image was not found in this workspace.",
        retryable: false,
        fallbackEligible: false,
      });
    }
    sourceImageUrl = await storage.createSignedUrl({
      path: sourceAsset.storage_path,
      expiresIn: 3600,
    });
    const { data: blob, error: dlErr } = await admin.storage
      .from(sourceAsset.storage_bucket)
      .download(sourceAsset.storage_path);
    if (dlErr || !blob) {
      throw new AiMediaProviderError({
        code: "FAILED",
        message: "Could not read source image for video generation.",
        retryable: false,
        fallbackEligible: false,
      });
    }
    sourceImageBase64 = Buffer.from(await blob.arrayBuffer()).toString("base64");
    sourceImageMimeType = sourceAsset.mime_type || "image/png";
  }

  const optimizedPrompt = buildOptimizedVideoPrompt({
    mode: input.mode,
    userPrompt: input.prompt,
    aspectRatio,
    durationSeconds,
    brandName: input.brandName,
  });

  const generationType =
    input.mode === "image_to_video" ? "VIDEO_I2V" : "VIDEO_T2V";
  const idempotencyKey =
    input.idempotencyKey ?? `ai-media:vid:${randomUUID()}`;
  const creditReservationKey = `${idempotencyKey}:credits`;
  const creditsNeeded = creditCost(catalog.creditAction);
  const estimatedCostUsd = Number(
    (catalog.estimatedCostUsdPerSecond * durationSeconds).toFixed(6),
  );

  await reserveCredits({
    workspaceId: input.workspaceId,
    userId: input.userId,
    action: catalog.creditAction,
    idempotencyKey: creditReservationKey,
    metadata: {
      generationType,
      modelKey: input.modelKey,
      aspectRatio,
      durationSeconds,
    },
  });

  const record = await createGenerationRecord({
    workspaceId: input.workspaceId,
    brandId: input.brandId,
    userId: input.userId,
    generationType,
    provider: catalog.provider,
    modelKey: input.modelKey,
    providerModelId: input.modelKey,
    requestedProvider: catalog.provider,
    prompt: input.prompt,
    optimizedPrompt,
    aspectRatio,
    durationSeconds,
    sourceAssetId: input.sourceAssetId ?? null,
    estimatedProviderCostUsd: estimatedCostUsd,
    creditsCharged: creditsNeeded,
    creditReservationKey,
    idempotencyKey,
  });

  const router = input.router ?? new CentralAiMediaRouter();

  try {
    const submitted = await router.submitVideo({
      modelKey: input.modelKey,
      gpuContext: { workspaceId: input.workspaceId, brandId: input.brandId, userId: input.userId },
      sourceAssetId: input.sourceAssetId ?? undefined,
      mode: input.mode,
      prompt: optimizedPrompt,
      aspectRatio,
      durationSeconds,
      sourceImageUrl,
      sourceImageBase64,
      sourceImageMimeType,
      idempotencyKey,
    });

    await updateGenerationProgress({
      generationId: record.id,
      status: submitted.status === "SUCCEEDED" ? "PROCESSING" : "PROCESSING",
      progressPercent: submitted.progressPercent,
      providerJobId: submitted.providerJobId,
      providerRequestId: submitted.providerRequestId,
      metadata: {
        ...record.metadata,
        ...submitted.metadata,
        providerModelId: submitted.providerModelId,
      },
    });

    const { data: updated } = await admin
      .from("ai_media_generations")
      .update({
        provider_model_id: submitted.providerModelId,
        retry_count: submitted.retryCount,
      })
      .eq("id", record.id)
      .select("*")
      .single();

    return {
      generation: (updated ?? record) as AiMediaGenerationRecord,
    };
  } catch (error) {
    const code =
      error instanceof AiMediaProviderError ? error.code : "FAILED";
    const message =
      error instanceof Error ? error.message : "Video generation submit failed.";
    await reverseCredits(
      creditReservationKey,
      `AI video generation failed (${code})`,
    );
    await markGenerationFailed({
      generationId: record.id,
      retryCount: 0,
      errorCode: code,
      errorMessage: message,
      creditsRefunded: creditsNeeded,
    });
    throw error;
  }
}

export async function pollAiMediaVideoGeneration(input: {
  generationId: string;
  workspaceId?: string;
  router?: CentralAiMediaRouter;
}): Promise<{ generation: AiMediaGenerationRecord; signedUrl: string | null }> {
  const admin = createSupabaseAdminClient();
  const storage = new SupabaseAssetStorage();

  let query = admin
    .from("ai_media_generations")
    .select("*")
    .eq("id", input.generationId);
  if (input.workspaceId) {
    query = query.eq("workspace_id", input.workspaceId);
  }
  const { data: row, error } = await query.single();
  if (error || !row) {
    throw new AiMediaProviderError({
      code: "INVALID_REQUEST",
      message: "Video generation record not found.",
      retryable: false,
      fallbackEligible: false,
    });
  }

  const record = row as AiMediaGenerationRecord;

  if (record.status === "SUCCEEDED" && record.output_asset_id) {
    const { data: asset } = await admin
      .from("assets")
      .select("storage_path")
      .eq("id", record.output_asset_id)
      .maybeSingle();
    const signedUrl = asset?.storage_path
      ? await storage.createSignedUrl({
          path: asset.storage_path,
          expiresIn: 3600,
        })
      : null;
    return { generation: record, signedUrl };
  }

  if (
    record.status === "FAILED" ||
    record.status === "CANCELLED" ||
    !record.provider_job_id
  ) {
    return { generation: record, signedUrl: null };
  }

  if (record.provider !== "google-veo" && record.provider !== "runpod" && record.provider !== "modal") {
    return { generation: record, signedUrl: null };
  }

  const router = input.router ?? new CentralAiMediaRouter();
  const polled = await router.pollVideo({
    provider: record.provider,
    modelKey: record.model_key as VideoGenerationModelKey,
    providerModelId: record.provider_model_id,
    providerJobId: record.provider_job_id,
  });

  if (polled.status === "QUEUED" || polled.status === "PROCESSING") {
    await updateGenerationProgress({
      generationId: record.id,
      status: polled.status,
      progressPercent: polled.progressPercent,
    });
    return {
      generation: {
        ...record,
        status: polled.status,
        progress_percent: polled.progressPercent,
      },
      signedUrl: null,
    };
  }

  if (polled.status === "FAILED" || polled.status === "CANCELLED") {
    if (record.credit_reservation_key) {
      await reverseCredits(
        record.credit_reservation_key,
        polled.errorMessage ?? "AI video generation failed",
      );
    }
    await markGenerationFailed({
      generationId: record.id,
      retryCount: record.retry_count,
      errorCode: polled.errorCode ?? "VIDEO_FAILED",
      errorMessage: polled.errorMessage ?? "Video generation failed.",
      creditsRefunded: record.credits_charged,
    });
    const { data: failedRow } = await admin
      .from("ai_media_generations")
      .select("*")
      .eq("id", record.id)
      .single();
    return {
      generation: (failedRow ?? record) as AiMediaGenerationRecord,
      signedUrl: null,
    };
  }

  // SUCCEEDED — persist MP4 in Supabase Storage and finalize credits
  if (!polled.videoBuffer) {
    throw new AiMediaProviderError({
      code: "FAILED",
      provider: record.provider,
      message: "Completed video poll did not include video bytes.",
      retryable: false,
      fallbackEligible: false,
    });
  }

  const assetId = randomUUID();
  const uploaded = await storage.upload({
    workspaceId: record.workspace_id,
    brandId: record.brand_id ?? record.workspace_id,
    kind: "generated",
    assetId,
    fileName: `${assetId}.mp4`,
    mimeType: polled.mimeType ?? "video/mp4",
    bytes: polled.videoBuffer,
  });

  const { error: assetInsertErr } = await admin.from("assets").insert({
    id: assetId,
    workspace_id: record.workspace_id,
    brand_id: record.brand_id,
    type: "GENERATED_VIDEO",
    source: "AI_GENERATED",
    storage_bucket: uploaded.bucket,
    storage_path: uploaded.path,
    mime_type: polled.mimeType ?? "video/mp4",
    file_size_bytes: polled.videoBuffer.byteLength,
    metadata: {
      aiMediaGenerationId: record.id,
      provider: record.provider,
      modelKey: record.model_key,
      durationSeconds: record.duration_seconds,
      aspectRatio: record.aspect_ratio,
    },
  });
  if (assetInsertErr) throw assetInsertErr;

  if (record.credit_reservation_key) {
    await finalizeCredits(record.credit_reservation_key);
  }

  const actualCostUsd =
    typeof polled.actualCostUsd === "number"
      ? polled.actualCostUsd
      : Number(record.estimated_provider_cost_usd);

  const completed = await markGenerationSucceeded({
    generationId: record.id,
    workspaceId: record.workspace_id,
    userId: record.user_id,
    generationType: record.generation_type,
    provider: record.provider,
    modelKey: record.model_key,
    providerModelId: record.provider_model_id,
    fallbackUsed: record.fallback_used,
    fallbackReason: record.fallback_reason,
    retryCount: record.retry_count,
    providerRequestId: record.provider_request_id,
    providerJobId: record.provider_job_id,
    outputAssetId: assetId,
    durationSeconds: record.duration_seconds,
    actualProviderCostUsd: actualCostUsd,
    costIsFinal: Boolean(polled.costIsFinal),
    metadata: { ...record.metadata, ...polled.metadata },
  });

  const signedUrl = await storage.createSignedUrl({
    path: uploaded.path,
    expiresIn: 3600,
  });

  return { generation: completed, signedUrl };
}

export async function pollPendingAiMediaVideos(limit = 20) {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("ai_media_generations")
    .select("id")
    .in("generation_type", ["VIDEO_I2V", "VIDEO_T2V"])
    .in("status", ["QUEUED", "PROCESSING"])
    .not("provider_job_id", "is", null)
    .order("created_at", { ascending: true })
    .limit(limit);

  if (error) throw error;
  const results = [];
  for (const row of data ?? []) {
    try {
      const res = await pollAiMediaVideoGeneration({ generationId: row.id });
      results.push({ id: row.id, status: res.generation.status });
    } catch (err) {
      results.push({
        id: row.id,
        status: "POLL_ERROR",
        error: err instanceof Error ? err.message : "Unknown error",
      });
    }
  }
  return results;
}

export async function listWorkspaceVideoGenerations(input: {
  workspaceId: string;
  limit?: number;
}) {
  const admin = createSupabaseAdminClient();
  const storage = new SupabaseAssetStorage();
  const { data, error } = await admin
    .from("ai_media_generations")
    .select("*")
    .eq("workspace_id", input.workspaceId)
    .in("generation_type", ["VIDEO_I2V", "VIDEO_T2V"])
    .order("created_at", { ascending: false })
    .limit(input.limit ?? 20);

  if (error) throw error;
  const rows = (data ?? []) as AiMediaGenerationRecord[];
  const assetIds = rows
    .map((r) => r.output_asset_id)
    .filter((id): id is string => Boolean(id));

  const pathById = new Map<string, string>();
  if (assetIds.length > 0) {
    const { data: assets } = await admin
      .from("assets")
      .select("id,storage_path")
      .in("id", assetIds);
    for (const asset of assets ?? []) {
      pathById.set(asset.id, asset.storage_path);
    }
  }

  return Promise.all(
    rows.map(async (row) => {
      const storagePath = row.output_asset_id
        ? pathById.get(row.output_asset_id)
        : undefined;
      let signedUrl: string | null = null;
      if (storagePath) {
        try {
          signedUrl = await storage.createSignedUrl({
            path: storagePath,
            expiresIn: 3600,
          });
        } catch {
          signedUrl = null;
        }
      }
      return { ...row, signedUrl };
    }),
  );
}
