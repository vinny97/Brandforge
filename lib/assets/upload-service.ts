import "server-only";

import { randomUUID } from "node:crypto";
import sharp from "sharp";

import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import {
  getInternalTestWorkspaceForWorkspace,
  requireInternalTestWorkspaceAccess,
} from "@/lib/internal-testing/access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { SupabaseAssetStorage } from "@/lib/storage/supabase";
import type { BrandAssetLibraryCategory } from "@/lib/assets/library-categories";
import { analyzeCreativeImage } from "@/lib/creatives/html-renderer/image-analysis";

const allowedMimeTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const maximumFileSize = 12 * 1024 * 1024;
const maximumPixels = 40_000_000;

export async function uploadBrandAssetForUser(input: {
  userId: string;
  brandId: string;
  file: File;
  category?: BrandAssetLibraryCategory;
}) {
  if (!input.file.size) throw new Error("Choose an image to upload.");
  if (
    !allowedMimeTypes.has(input.file.type) ||
    input.file.size > maximumFileSize
  )
    throw new Error("Upload a PNG, JPEG, or WebP image smaller than 12 MB.");

  const database = createSupabaseAdminClient();
  const { data: brand, error: brandError } = await database
    .from("brands")
    .select("id,workspace_id")
    .eq("id", input.brandId)
    .single();
  if (brandError) throw brandError;
  await requireWorkspaceAccess(input.userId, brand.workspace_id, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);
  const testWorkspace = await getInternalTestWorkspaceForWorkspace(
    brand.workspace_id,
  );
  if (testWorkspace)
    await requireInternalTestWorkspaceAccess(input.userId, testWorkspace.id, {
      write: true,
    });

  const bytes = Buffer.from(await input.file.arrayBuffer());
  const metadata = await sharp(bytes, {
    failOn: "error",
    limitInputPixels: maximumPixels,
  }).metadata();
  if (!metadata.width || !metadata.height)
    throw new Error("The image dimensions could not be read.");
  if (metadata.width * metadata.height > maximumPixels)
    throw new Error("This image is too large to process safely.");
  const visualAnalysis = await analyzeCreativeImage(bytes);

  const assetId = randomUUID();
  const storage = new SupabaseAssetStorage();
  const stored = await storage.upload({
    workspaceId: brand.workspace_id,
    brandId: brand.id,
    assetId,
    kind: "uploads",
    bytes,
    mimeType: input.file.type,
    fileName: input.file.name,
  });
  const { error } = await database.from("assets").insert({
    id: assetId,
    workspace_id: brand.workspace_id,
    brand_id: brand.id,
    type: input.category === "PRODUCTS" ? "PRODUCT_IMAGE" : "REFERENCE_IMAGE",
    source: "UPLOAD",
    storage_bucket: stored.bucket,
    storage_path: stored.path,
    mime_type: input.file.type,
    width: metadata.width,
    height: metadata.height,
    file_size_bytes: bytes.byteLength,
    approval_status: "APPROVED",
    eligibility_status: "READY_TO_USE",
    subject_tags: input.category ? [input.category.toLowerCase()] : [],
    metadata: {
      sourceProvenance: "CUSTOMER_UPLOAD",
      originalName: input.file.name.slice(0, 180),
      visualAnalysisVersion: 1,
      visualAnalysis,
      protectedRegions: visualAnalysis.estimatedProtectedRegions,
      ...(input.category ? { libraryCategory: input.category } : {}),
    },
  });
  if (error) {
    await storage.delete({ path: stored.path }).catch(() => undefined);
    throw error;
  }
  return {
    id: assetId,
    workspaceId: brand.workspace_id,
    brandId: brand.id,
    bucket: stored.bucket,
    path: stored.path,
    width: metadata.width,
    height: metadata.height,
    fileName: input.file.name,
  };
}
