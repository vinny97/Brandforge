"use server";

import { revalidatePath } from "next/cache";

import { requireUser } from "@/lib/auth/require-user";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { uploadBrandAssetForUser } from "@/lib/assets/upload-service";
import {
  getInternalTestWorkspaceForWorkspace,
  requireInternalTestWorkspaceAccess,
} from "@/lib/internal-testing/access";

async function ownedAsset(assetId: string, brandId: string, userId: string) {
  const database = createSupabaseAdminClient();
  const { data, error } = await database
    .from("assets")
    .select("id,workspace_id,brand_id")
    .eq("id", assetId)
    .eq("brand_id", brandId)
    .single();
  if (error) throw error;
  await requireWorkspaceAccess(userId, data.workspace_id, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);
  const testWorkspace = await getInternalTestWorkspaceForWorkspace(
    data.workspace_id,
  );
  if (testWorkspace)
    await requireInternalTestWorkspaceAccess(userId, testWorkspace.id, {
      write: true,
    });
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
  if (!(file instanceof File)) throw new Error("Choose an image to upload.");
  await uploadBrandAssetForUser({ userId: user.id, brandId, file });
  revalidatePath("/app/brand/assets");
}
