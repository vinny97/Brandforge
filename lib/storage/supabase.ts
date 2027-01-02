import "server-only";
import { mirrorAsset } from "./r2";
import { extname } from "node:path";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getServerEnvironment } from "@/lib/config/env";
import { AssetUploadError } from "@/lib/domain/errors";
import type { AssetStorage } from "@/lib/domain/services";

export function sanitiseFileName(fileName: string) {
  const extension = extname(fileName)
    .toLowerCase()
    .replace(/[^.a-z0-9]/g, "")
    .slice(0, 8);
  return extension || "";
}

export function buildStorageKey(input: {
  workspaceId: string;
  brandId?: string;
  projectId?: string;
  kind: "uploads" | "generated" | "final";
  assetId: string;
  fileName?: string;
}) {
  const extension = input.fileName ? sanitiseFileName(input.fileName) : "";
  if (input.projectId)
    return `workspaces/${input.workspaceId}/projects/${input.projectId}/${input.kind}/${input.assetId}${extension}`;
  if (!input.brandId) throw new AssetUploadError();
  return `workspaces/${input.workspaceId}/brands/${input.brandId}/${input.kind}/${input.assetId}${extension}`;
}

export class SupabaseAssetStorage implements AssetStorage {
  private readonly bucket = getServerEnvironment().SUPABASE_ASSET_BUCKET;

  async upload(input: Parameters<AssetStorage["upload"]>[0]) {
    const path = buildStorageKey(input);
    const { error } = await createSupabaseAdminClient()
      .storage.from(this.bucket)
      .upload(path, input.bytes, {
        contentType: input.mimeType,
        upsert: false,
        cacheControl: "31536000",
      });
    if (error) throw new AssetUploadError();
    await mirrorAsset(path, input).catch(() =>
      console.warn("R2 mirror upload failed", input.assetId),
    );
    return { bucket: this.bucket, path };
  }

  async createSignedUrl({
    path,
    expiresIn = 900,
  }: {
    path: string;
    expiresIn?: number;
  }) {
    const { data, error } = await createSupabaseAdminClient()
      .storage.from(this.bucket)
      .createSignedUrl(path, expiresIn);
    if (error || !data) throw new AssetUploadError();
    return data.signedUrl;
  }

  async delete({ path }: { path: string }) {
    await mirrorAsset(path);
    const { error } = await createSupabaseAdminClient()
      .storage.from(this.bucket)
      .remove([path]);
    if (error) throw new AssetUploadError();
  }
}
