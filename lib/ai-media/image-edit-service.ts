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
import { IMAGE_EDIT_MODELS, selectRecommendedEditModel } from "./models";
import { CentralAiMediaRouter } from "./router";
import type {
  ImageEditModelKey,
  ImageEditTaskType,
  ImageQuality,
} from "./types";

export type ImageEditVersionRecord = {
  id: string;
  workspace_id: string;
  brand_id: string | null;
  root_asset_id: string;
  parent_version_id: string | null;
  version_number: number;
  asset_id: string;
  generation_id: string | null;
  edit_instruction: string | null;
  provider: string | null;
  model_key: string | null;
  is_original: boolean;
  is_current: boolean;
  created_by: string;
  created_at: string;
};

function extensionForMime(mimeType: string) {
  if (mimeType.includes("jpeg") || mimeType.includes("jpg")) return ".jpg";
  if (mimeType.includes("webp")) return ".webp";
  return ".png";
}

export async function uploadSourceImageForEdit(input: {
  workspaceId: string;
  brandId: string;
  bytes: Buffer;
  mimeType: string;
  fileName?: string;
}): Promise<{ assetId: string; storagePath: string }> {
  const assetId = randomUUID();
  const storage = new SupabaseAssetStorage();
  const uploaded = await storage.upload({
    workspaceId: input.workspaceId,
    brandId: input.brandId,
    kind: "uploads",
    assetId,
    fileName:
      input.fileName ?? `${assetId}${extensionForMime(input.mimeType)}`,
    mimeType: input.mimeType,
    bytes: input.bytes,
  });

  const admin = createSupabaseAdminClient();
  const { error } = await admin.from("assets").insert({
    id: assetId,
    workspace_id: input.workspaceId,
    brand_id: input.brandId,
    type: "REFERENCE_IMAGE",
    source: "UPLOAD",
    storage_bucket: uploaded.bucket,
    storage_path: uploaded.path,
    mime_type: input.mimeType,
    file_size_bytes: input.bytes.byteLength,
    metadata: { uploadedForAiEdit: true },
  });
  if (error) throw error;
  return { assetId, storagePath: uploaded.path };
}

export async function editAiMediaImage(input: {
  workspaceId: string;
  brandId: string;
  userId: string;
  sourceAssetId: string;
  rootAssetId?: string;
  parentVersionId?: string | null;
  instruction: string;
  taskType?: ImageEditTaskType;
  preserveTextAndLogos?: boolean;
  quality?: ImageQuality;
  modelKey?: ImageEditModelKey;
  idempotencyKey?: string;
  router?: CentralAiMediaRouter;
}): Promise<{
  generation: AiMediaGenerationRecord;
  version: ImageEditVersionRecord;
  assetId: string;
  rootAssetId: string;
  signedUrl: string;
}> {
  const admin = createSupabaseAdminClient();
  const storage = new SupabaseAssetStorage();

  const { data: sourceAsset, error: assetErr } = await admin
    .from("assets")
    .select("id,storage_bucket,storage_path,mime_type,width,height")
    .eq("id", input.sourceAssetId)
    .eq("workspace_id", input.workspaceId)
    .single();
  if (assetErr || !sourceAsset) {
    throw new AiMediaProviderError({
      code: "INVALID_REQUEST",
      message: "Source image asset was not found in this workspace.",
      retryable: false,
      fallbackEligible: false,
    });
  }

  const rootAssetId = input.rootAssetId ?? sourceAsset.id;
  const taskType: ImageEditTaskType = input.taskType ?? "general";
  const quality: ImageQuality = input.quality ?? "standard";
  const preserveTextAndLogos = Boolean(input.preserveTextAndLogos);

  const selectedModelKey: ImageEditModelKey =
    input.modelKey ??
    selectRecommendedEditModel({
      taskType,
      quality,
      preserveTextAndLogos,
    });
  const catalog = IMAGE_EDIT_MODELS[selectedModelKey];
  if (!catalog) {
    throw new AiMediaProviderError({
      code: "INVALID_REQUEST",
      message: `Unsupported image edit model: ${selectedModelKey}`,
      retryable: false,
      fallbackEligible: false,
    });
  }

  // Ensure v0 (original immutable image) exists in version history
  const { data: existingVersions } = await admin
    .from("ai_image_edit_versions")
    .select("id,version_number")
    .eq("workspace_id", input.workspaceId)
    .eq("root_asset_id", rootAssetId)
    .order("version_number", { ascending: false });

  let nextVersionNumber = 1;
  let parentVersionId = input.parentVersionId ?? null;

  if (!existingVersions || existingVersions.length === 0) {
    const { data: originalVersion } = await admin
      .from("ai_image_edit_versions")
      .insert({
        workspace_id: input.workspaceId,
        brand_id: input.brandId,
        root_asset_id: rootAssetId,
        parent_version_id: null,
        version_number: 0,
        asset_id: rootAssetId,
        generation_id: null,
        edit_instruction: "Original image",
        provider: null,
        model_key: null,
        is_original: true,
        is_current: true,
        created_by: input.userId,
      })
      .select("id")
      .single();
    parentVersionId = parentVersionId ?? originalVersion?.id ?? null;
    nextVersionNumber = 1;
  } else {
    nextVersionNumber = (existingVersions[0]?.version_number ?? 0) + 1;
    parentVersionId = parentVersionId ?? existingVersions[0]?.id ?? null;
  }

  // Download source bytes (never mutating the original storage object)
  const { data: downloadedBlob, error: downloadError } = await admin.storage
    .from(sourceAsset.storage_bucket)
    .download(sourceAsset.storage_path);
  if (downloadError || !downloadedBlob) {
    throw new AiMediaProviderError({
      code: "FAILED",
      message: "Could not read source image from storage.",
      retryable: false,
      fallbackEligible: false,
    });
  }
  const sourceImageBuffer = Buffer.from(await downloadedBlob.arrayBuffer());
  const sourceImageUrl = await storage.createSignedUrl({
    path: sourceAsset.storage_path,
    expiresIn: 3600,
  });

  const idempotencyKey =
    input.idempotencyKey ?? `ai-media:edit:${randomUUID()}`;
  const creditReservationKey = `${idempotencyKey}:credits`;
  const creditsNeeded = creditCost(catalog.creditAction);

  await reserveCredits({
    workspaceId: input.workspaceId,
    userId: input.userId,
    action: catalog.creditAction,
    idempotencyKey: creditReservationKey,
    metadata: {
      generationType: "IMAGE_EDIT",
      modelKey: selectedModelKey,
      rootAssetId,
      sourceAssetId: sourceAsset.id,
      taskType,
    },
  });

  const record = await createGenerationRecord({
    workspaceId: input.workspaceId,
    brandId: input.brandId,
    userId: input.userId,
    generationType: "IMAGE_EDIT",
    provider: catalog.provider,
    modelKey: selectedModelKey,
    providerModelId: selectedModelKey,
    requestedProvider: catalog.provider,
    prompt: input.instruction,
    quality,
    width: sourceAsset.width,
    height: sourceAsset.height,
    resolution:
      sourceAsset.width && sourceAsset.height
        ? `${sourceAsset.width}x${sourceAsset.height}`
        : null,
    sourceAssetId: sourceAsset.id,
    estimatedProviderCostUsd: catalog.estimatedCostUsd,
    creditsCharged: creditsNeeded,
    creditReservationKey,
    idempotencyKey,
    metadata: {
      rootAssetId,
      taskType,
      preserveTextAndLogos,
    },
  });

  const router = input.router ?? new CentralAiMediaRouter();
  const fallbackModelKey: ImageEditModelKey | undefined =
    selectedModelKey === "ideogram-4.6-precise-edit"
      ? "nano-banana"
      : selectedModelKey === "nano-banana"
        ? "seedream-4.0-edit"
        : undefined;

  try {
    const result = await router.editImage({
      modelKey: selectedModelKey,
      fallbackModelKey,
      request: {
        instruction: input.instruction,
        taskType,
        preserveTextAndLogos,
        quality,
        sourceImageBuffer,
        sourceMimeType: sourceAsset.mime_type || "image/png",
        sourceImageUrl,
        width: sourceAsset.width ?? undefined,
        height: sourceAsset.height ?? undefined,
        idempotencyKey,
      },
    });

    // Save edited output as a brand-new immutable asset
    const newAssetId = randomUUID();
    const uploaded = await storage.upload({
      workspaceId: input.workspaceId,
      brandId: input.brandId,
      kind: "generated",
      assetId: newAssetId,
      fileName: `${newAssetId}${extensionForMime(result.mimeType)}`,
      mimeType: result.mimeType,
      bytes: result.imageBuffer,
    });

    const { error: insertAssetErr } = await admin.from("assets").insert({
      id: newAssetId,
      workspace_id: input.workspaceId,
      brand_id: input.brandId,
      type: "GENERATED_IMAGE",
      source: "AI_GENERATED",
      storage_bucket: uploaded.bucket,
      storage_path: uploaded.path,
      mime_type: result.mimeType,
      width: result.width ?? sourceAsset.width,
      height: result.height ?? sourceAsset.height,
      file_size_bytes: result.imageBuffer.byteLength,
      metadata: {
        aiMediaGenerationId: record.id,
        rootAssetId,
        sourceAssetId: sourceAsset.id,
        versionNumber: nextVersionNumber,
        provider: result.provider,
        modelKey: result.modelKey,
        editInstruction: input.instruction,
      },
    });
    if (insertAssetErr) throw insertAssetErr;

    // Mark previous versions non-current and insert new version as current
    await admin
      .from("ai_image_edit_versions")
      .update({ is_current: false })
      .eq("workspace_id", input.workspaceId)
      .eq("root_asset_id", rootAssetId);

    const { data: versionRow, error: versionErr } = await admin
      .from("ai_image_edit_versions")
      .insert({
        workspace_id: input.workspaceId,
        brand_id: input.brandId,
        root_asset_id: rootAssetId,
        parent_version_id: parentVersionId,
        version_number: nextVersionNumber,
        asset_id: newAssetId,
        generation_id: record.id,
        edit_instruction: input.instruction,
        provider: result.provider,
        model_key: result.modelKey,
        is_original: false,
        is_current: true,
        created_by: input.userId,
      })
      .select("*")
      .single();
    if (versionErr || !versionRow) throw versionErr;

    await finalizeCredits(creditReservationKey);

    const completed = await markGenerationSucceeded({
      generationId: record.id,
      workspaceId: input.workspaceId,
      userId: input.userId,
      generationType: "IMAGE_EDIT",
      provider: result.provider,
      modelKey: result.modelKey,
      providerModelId: result.providerModelId,
      fallbackUsed: result.fallbackUsed,
      fallbackReason: result.fallbackReason,
      retryCount: result.retryCount,
      providerRequestId: result.providerRequestId ?? null,
      outputAssetId: newAssetId,
      width: result.width ?? sourceAsset.width,
      height: result.height ?? sourceAsset.height,
      actualProviderCostUsd: result.actualCostUsd,
      costIsFinal: result.costIsFinal,
      latencyMs: result.latencyMs,
      metadata: {
        ...result.metadata,
        rootAssetId,
        versionNumber: nextVersionNumber,
      },
    });

    const signedUrl = await storage.createSignedUrl({
      path: uploaded.path,
      expiresIn: 3600,
    });

    return {
      generation: completed,
      version: versionRow as ImageEditVersionRecord,
      assetId: newAssetId,
      rootAssetId,
      signedUrl,
    };
  } catch (error) {
    const code =
      error instanceof AiMediaProviderError ? error.code : "FAILED";
    const message =
      error instanceof Error ? error.message : "Image editing failed.";
    await reverseCredits(
      creditReservationKey,
      `AI image edit failed (${code})`,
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

export async function listImageEditVersions(input: {
  workspaceId: string;
  rootAssetId: string;
}) {
  const admin = createSupabaseAdminClient();
  const storage = new SupabaseAssetStorage();
  const { data, error } = await admin
    .from("ai_image_edit_versions")
    .select("*")
    .eq("workspace_id", input.workspaceId)
    .eq("root_asset_id", input.rootAssetId)
    .order("version_number", { ascending: false });

  if (error) throw error;
  const versions = (data ?? []) as ImageEditVersionRecord[];
  const assetIds = versions.map((v) => v.asset_id);
  const pathByAssetId = new Map<string, string>();
  if (assetIds.length > 0) {
    const { data: assets } = await admin
      .from("assets")
      .select("id,storage_path")
      .in("id", assetIds);
    for (const asset of assets ?? []) {
      pathByAssetId.set(asset.id, asset.storage_path);
    }
  }

  return Promise.all(
    versions.map(async (version) => {
      const storagePath = pathByAssetId.get(version.asset_id);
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
      return { ...version, signedUrl };
    }),
  );
}

export async function revertImageEditVersion(input: {
  workspaceId: string;
  rootAssetId: string;
  versionId: string;
}) {
  const admin = createSupabaseAdminClient();
  const { data: target, error: findErr } = await admin
    .from("ai_image_edit_versions")
    .select("*")
    .eq("id", input.versionId)
    .eq("workspace_id", input.workspaceId)
    .eq("root_asset_id", input.rootAssetId)
    .single();
  if (findErr || !target) {
    throw new AiMediaProviderError({
      code: "INVALID_REQUEST",
      message: "Target image version was not found.",
      retryable: false,
      fallbackEligible: false,
    });
  }

  await admin
    .from("ai_image_edit_versions")
    .update({ is_current: false })
    .eq("workspace_id", input.workspaceId)
    .eq("root_asset_id", input.rootAssetId);

  const { data: updated, error: updateErr } = await admin
    .from("ai_image_edit_versions")
    .update({ is_current: true })
    .eq("id", input.versionId)
    .select("*")
    .single();

  if (updateErr || !updated) throw updateErr;
  return updated as ImageEditVersionRecord;
}
