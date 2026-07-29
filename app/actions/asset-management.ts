"use server";

import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { revalidatePath } from "next/cache";

import { requireUser } from "@/lib/auth/require-user";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { SupabaseAssetStorage } from "@/lib/storage/supabase";
import {
  getInternalTestWorkspaceForWorkspace,
  requireInternalTestWorkspaceAccess,
} from "@/lib/internal-testing/access";

const allowedMimeTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

async function ownedAsset(assetId: string, brandId: string, userId: string) {
  const database = createSupabaseAdminClient();
  const { data, error } = await database
    .from("assets")
    .select("id,workspace_id,brand_id")
    .eq("id", assetId)
    .eq("brand_id", brandId)
    .single();
  if (error) throw error;
  await requireWorkspaceAccess(userId, data.workspace_id, ["OWNER", "ADMIN", "EDITOR"]);
  const testWorkspace = await getInternalTestWorkspaceForWorkspace(data.workspace_id);
  if (testWorkspace) await requireInternalTestWorkspaceAccess(userId, testWorkspace.id, { write: true });
  return data;
}

export async function updateBrandAssetPreferences(formData: FormData) {
  const user = await requireUser();
  const assetId = String(formData.get("assetId") ?? "");
  const brandId = String(formData.get("brandId") ?? "");
  const doNotUse = formData.get("doNotUse") === "true";
  const isPreferred = formData.get("isPreferred") === "true";
  const approvalStatus = String(formData.get("approvalStatus") ?? "APPROVED");
  if (!["PENDING", "APPROVED", "REJECTED", "ARCHIVED"].includes(approvalStatus))
    throw new Error("Invalid asset approval status.");
  const asset = await ownedAsset(assetId, brandId, user.id);
  const { error } = await createSupabaseAdminClient()
    .from("assets")
    .update({
      is_preferred: doNotUse ? false : isPreferred,
      do_not_use: doNotUse,
      approval_status: approvalStatus,
    })
    .eq("id", asset.id)
    .eq("workspace_id", asset.workspace_id)
    .eq("brand_id", brandId);
  if (error) throw error;
  revalidatePath("/app/brand/assets");
}

export async function uploadBrandAsset(formData: FormData) {
  const user = await requireUser();
  const brandId = String(formData.get("brandId") ?? "");
  const file = formData.get("file");
  if (!(file instanceof File) || !file.size) throw new Error("Choose an image to upload.");
  if (!allowedMimeTypes.has(file.type) || file.size > 12 * 1024 * 1024)
    throw new Error("Upload a PNG, JPEG, or WebP image smaller than 12 MB.");
  const database = createSupabaseAdminClient();
  const { data: brand, error: brandError } = await database
    .from("brands")
    .select("id,workspace_id")
    .eq("id", brandId)
    .single();
  if (brandError) throw brandError;
  await requireWorkspaceAccess(user.id, brand.workspace_id, ["OWNER", "ADMIN", "EDITOR"]);
  const testWorkspace = await getInternalTestWorkspaceForWorkspace(brand.workspace_id);
  if (testWorkspace) await requireInternalTestWorkspaceAccess(user.id, testWorkspace.id, { write: true });
  const bytes = Buffer.from(await file.arrayBuffer());
  const metadata = await sharp(bytes).metadata();
  if (!metadata.width || !metadata.height) throw new Error("The image dimensions could not be read.");
  const assetId = randomUUID();
  const stored = await new SupabaseAssetStorage().upload({
    workspaceId: brand.workspace_id,
    brandId: brand.id,
    assetId,
    kind: "uploads",
    bytes,
    mimeType: file.type,
    fileName: file.name,
  });
  const { error } = await database.from("assets").insert({
    id: assetId,
    workspace_id: brand.workspace_id,
    brand_id: brand.id,
    type: "REFERENCE_IMAGE",
    source: "UPLOAD",
    storage_bucket: stored.bucket,
    storage_path: stored.path,
    mime_type: file.type,
    width: metadata.width,
    height: metadata.height,
    file_size_bytes: bytes.byteLength,
    approval_status: "APPROVED",
    eligibility_status: "READY_TO_USE",
    metadata: { sourceProvenance: "CUSTOMER_UPLOAD" },
  });
  if (error) throw error;
  revalidatePath("/app/brand/assets");
}
