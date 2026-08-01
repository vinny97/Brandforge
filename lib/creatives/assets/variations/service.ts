import "server-only";

import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { SupabaseAssetStorage } from "@/lib/storage/supabase";
import { renderAssetVariation } from "./renderer";
import type {
  AssetVariationParameters,
  AssetVariationProvenance,
  AssetVariationType,
  NormalizedCrop,
} from "./types";

export function buildAssetVariationProvenance(input: {
  sourceAssetIds: string[];
  type: AssetVariationType;
  parameters: AssetVariationParameters;
  crop: NormalizedCrop | null;
  createdAssetId: string;
  generatedAt: string;
}): AssetVariationProvenance {
  if (!input.sourceAssetIds.length)
    throw new Error("A source asset is required.");
  return {
    originalAssetId: input.sourceAssetIds[0],
    originalAssetIds: [...input.sourceAssetIds],
    transformationType: input.type,
    transformationParameters: input.parameters,
    cropCoordinates: input.crop,
    createdAssetId: input.createdAssetId,
    generatedAt: input.generatedAt,
  };
}

export async function createAssetVariation(input: {
  database: SupabaseClient;
  workspaceId: string;
  brandId: string;
  sourceAssetIds: string[];
  type: AssetVariationType;
  parameters?: AssetVariationParameters;
  crop?: NormalizedCrop | null;
}) {
  const sourceAssetIds = [...new Set(input.sourceAssetIds)].slice(0, 4);
  const { data: assets, error } = await input.database
    .from("assets")
    .select(
      "id,workspace_id,brand_id,storage_bucket,storage_path,approval_status,eligibility_status,do_not_use",
    )
    .eq("workspace_id", input.workspaceId)
    .eq("brand_id", input.brandId)
    .in("id", sourceAssetIds);
  if (error) throw error;
  if (
    assets?.length !== sourceAssetIds.length ||
    assets.some(
      (asset) =>
        asset.approval_status !== "APPROVED" ||
        asset.eligibility_status === "UNSUITABLE" ||
        asset.do_not_use,
    )
  )
    throw new Error("Only approved genuine assets can be transformed.");
  const byId = new Map(assets.map((asset) => [asset.id, asset]));
  const sources = await Promise.all(
    sourceAssetIds.map(async (id) => {
      const asset = byId.get(id)!;
      const { data, error: downloadError } = await input.database.storage
        .from(asset.storage_bucket)
        .download(asset.storage_path);
      if (downloadError || !data)
        throw downloadError ?? new Error("Source asset unavailable.");
      return Buffer.from(await data.arrayBuffer());
    }),
  );
  const parameters = input.parameters ?? {};
  const crop = input.crop ?? null;
  const rendered = await renderAssetVariation({
    type: input.type,
    sources,
    parameters,
    crop,
  });
  const assetId = randomUUID();
  const generatedAt = new Date().toISOString();
  const provenance = buildAssetVariationProvenance({
    sourceAssetIds,
    type: input.type,
    parameters,
    crop,
    createdAssetId: assetId,
    generatedAt,
  });
  const stored = await new SupabaseAssetStorage().upload({
    workspaceId: input.workspaceId,
    brandId: input.brandId,
    assetId,
    kind: "generated",
    bytes: rendered.bytes,
    mimeType: rendered.mimeType,
    fileName: ".png",
  });
  const { error: insertError } = await input.database.from("assets").insert({
    id: assetId,
    workspace_id: input.workspaceId,
    brand_id: input.brandId,
    type: "REFERENCE_IMAGE",
    source: "DERIVED",
    storage_bucket: stored.bucket,
    storage_path: stored.path,
    mime_type: rendered.mimeType,
    width: rendered.width,
    height: rendered.height,
    file_size_bytes: rendered.bytes.byteLength,
    approval_status: "APPROVED",
    eligibility_status: "READY_TO_USE",
    metadata: {
      sourceProvenance: "REAL_ASSET_DERIVATIVE",
      ...provenance,
    },
  });
  if (insertError) {
    await new SupabaseAssetStorage()
      .delete({ path: stored.path })
      .catch(() => undefined);
    throw insertError;
  }
  const { error: variationError } = await input.database
    .from("asset_variations")
    .insert({
      workspace_id: input.workspaceId,
      brand_id: input.brandId,
      source_asset_id: provenance.originalAssetId,
      source_asset_ids: provenance.originalAssetIds,
      created_asset_id: assetId,
      transformation_type: input.type,
      transformation_parameters: parameters,
      crop_coordinates: crop,
      generated_at: generatedAt,
    });
  if (variationError) {
    await input.database.from("assets").delete().eq("id", assetId);
    await new SupabaseAssetStorage()
      .delete({ path: stored.path })
      .catch(() => undefined);
    throw variationError;
  }
  return { assetId, provenance };
}
