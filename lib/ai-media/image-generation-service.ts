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
  type AiMediaGenerationRecord,
} from "./cost-tracker";
import { AiMediaProviderError } from "./errors";
import { IMAGE_GENERATION_MODELS, resolveImageDimensions } from "./models";
import { CentralAiMediaRouter } from "./router";
import type {
  ImageAspectRatio,
  ImageGenerationModelKey,
  ImageGenerationProviderId,
  ImageQuality,
} from "./types";

function extensionForMime(mimeType: string) {
  if (mimeType.includes("jpeg") || mimeType.includes("jpg")) return ".jpg";
  if (mimeType.includes("webp")) return ".webp";
  return ".png";
}

export async function generateAiMediaImage(input: {
  workspaceId: string;
  brandId: string;
  userId: string;
  modelKey: ImageGenerationModelKey;
  preferredProvider?: ImageGenerationProviderId;
  prompt: string;
  negativePrompt?: string;
  aspectRatio: ImageAspectRatio;
  quality?: ImageQuality;
  idempotencyKey?: string;
  router?: CentralAiMediaRouter;
}): Promise<{
  generation: AiMediaGenerationRecord;
  assetId: string;
  signedUrl: string;
}> {
  const catalog = IMAGE_GENERATION_MODELS[input.modelKey];
  if (!catalog) {
    throw new AiMediaProviderError({
      code: "INVALID_REQUEST",
      message: `Unsupported image generation model: ${input.modelKey}`,
      retryable: false,
      fallbackEligible: false,
    });
  }

  const quality: ImageQuality =
    input.quality && catalog.supportedQualities.includes(input.quality)
      ? input.quality
      : catalog.supportedQualities[0]!;
  const dimensions = resolveImageDimensions(input.aspectRatio, quality);
  const idempotencyKey =
    input.idempotencyKey ?? `ai-media:img:${randomUUID()}`;
  const creditReservationKey = `${idempotencyKey}:credits`;
  const creditsNeeded = creditCost(catalog.creditAction);

  // Reserve credits before calling external providers (enforces allowance)
  await reserveCredits({
    workspaceId: input.workspaceId,
    userId: input.userId,
    action: catalog.creditAction,
    idempotencyKey: creditReservationKey,
    metadata: {
      generationType: "IMAGE_GENERATION",
      modelKey: input.modelKey,
      aspectRatio: input.aspectRatio,
      quality,
    },
  });

  const router = input.router ?? new CentralAiMediaRouter();
  const initialProvider = input.preferredProvider ?? catalog.defaultProvider;
  const estimatedCost =
    catalog.estimatedCostUsdByProvider[initialProvider] ?? 0.025;

  const record = await createGenerationRecord({
    workspaceId: input.workspaceId,
    brandId: input.brandId,
    userId: input.userId,
    generationType: "IMAGE_GENERATION",
    provider: initialProvider,
    modelKey: input.modelKey,
    providerModelId: input.modelKey,
    requestedProvider: initialProvider,
    prompt: input.prompt,
    aspectRatio: input.aspectRatio,
    quality,
    resolution: `${dimensions.width}x${dimensions.height}`,
    width: dimensions.width,
    height: dimensions.height,
    estimatedProviderCostUsd: estimatedCost,
    creditsCharged: creditsNeeded,
    creditReservationKey,
    idempotencyKey,
  });

  try {
    const result = await router.generateImage({
      modelKey: input.modelKey,
      preferredProvider: input.preferredProvider,
      gpuContext: { workspaceId: input.workspaceId, brandId: input.brandId, userId: input.userId },
      prompt: input.prompt,
      negativePrompt: input.negativePrompt,
      aspectRatio: input.aspectRatio,
      quality,
      idempotencyKey,
    });

    const assetId = randomUUID();
    const storage = new SupabaseAssetStorage();
    const uploaded = await storage.upload({
      workspaceId: input.workspaceId,
      brandId: input.brandId,
      kind: "generated",
      assetId,
      fileName: `${assetId}${extensionForMime(result.mimeType)}`,
      mimeType: result.mimeType,
      bytes: result.imageBuffer,
    });

    const admin = createSupabaseAdminClient();
    const { error: assetError } = await admin.from("assets").insert({
      id: assetId,
      workspace_id: input.workspaceId,
      brand_id: input.brandId,
      type: "GENERATED_IMAGE",
      source: "AI_GENERATED",
      storage_bucket: uploaded.bucket,
      storage_path: uploaded.path,
      mime_type: result.mimeType,
      width: result.width,
      height: result.height,
      file_size_bytes: result.imageBuffer.byteLength,
      metadata: {
        aiMediaGenerationId: record.id,
        provider: result.provider,
        modelKey: result.modelKey,
        providerModelId: result.providerModelId,
        aspectRatio: input.aspectRatio,
        quality,
        fallbackUsed: result.fallbackUsed,
        actualCostUsd: result.actualCostUsd,
      },
    });
    if (assetError) throw assetError;

    await finalizeCredits(creditReservationKey);

    const completed = await markGenerationSucceeded({
      generationId: record.id,
      workspaceId: input.workspaceId,
      userId: input.userId,
      generationType: "IMAGE_GENERATION",
      provider: result.provider,
      modelKey: result.modelKey,
      providerModelId: result.providerModelId,
      fallbackUsed: result.fallbackUsed,
      fallbackReason: result.fallbackReason,
      retryCount: result.retryCount,
      providerRequestId: result.providerRequestId ?? null,
      outputAssetId: assetId,
      width: result.width,
      height: result.height,
      resolution: `${result.width}x${result.height}`,
      actualProviderCostUsd: result.actualCostUsd,
      costIsFinal: result.costIsFinal,
      latencyMs: result.latencyMs,
      metadata: result.metadata,
    });

    const signedUrl = await storage.createSignedUrl({
      path: uploaded.path,
      expiresIn: 3600,
    });

    return { generation: completed, assetId, signedUrl };
  } catch (error) {
    const code =
      error instanceof AiMediaProviderError ? error.code : "FAILED";
    const message =
      error instanceof Error ? error.message : "Image generation failed.";
    await reverseCredits(
      creditReservationKey,
      `AI image generation failed (${code})`,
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

export async function listWorkspaceImageGenerations(input: {
  workspaceId: string;
  limit?: number;
}) {
  const admin = createSupabaseAdminClient();
  const storage = new SupabaseAssetStorage();
  const { data, error } = await admin
    .from("ai_media_generations")
    .select("*")
    .eq("workspace_id", input.workspaceId)
    .eq("generation_type", "IMAGE_GENERATION")
    .order("created_at", { ascending: false })
    .limit(input.limit ?? 30);

  if (error) throw error;
  const rows = (data ?? []) as AiMediaGenerationRecord[];
  const assetIds = rows
    .map((row) => row.output_asset_id)
    .filter((id): id is string => Boolean(id));

  const assetPathById = new Map<string, string>();
  if (assetIds.length > 0) {
    const { data: assets } = await admin
      .from("assets")
      .select("id,storage_path")
      .in("id", assetIds);
    for (const asset of assets ?? []) {
      assetPathById.set(asset.id, asset.storage_path);
    }
  }

  return Promise.all(
    rows.map(async (row) => {
      const storagePath = row.output_asset_id
        ? assetPathById.get(row.output_asset_id)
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
