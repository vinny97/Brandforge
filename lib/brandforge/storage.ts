import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { BrandForgeError } from "./errors";

export type AssetUpload = {
  workspaceId: string;
  brandId: string;
  scope:
    | "uploads"
    | "sources"
    | "generated"
    | "versions"
    | "campaigns"
    | "exports";
  ownerId?: string;
  filename: string;
  mimeType: string;
  bytes: Uint8Array;
};

export interface AssetStorage {
  upload(input: AssetUpload): Promise<{ bucket: string; path: string }>;
  createSignedUrl(path: string, expiresInSeconds?: number): Promise<string>;
  delete(path: string): Promise<void>;
  copy(from: string, to: string): Promise<void>;
  exists(path: string): Promise<boolean>;
}

const extensionFor = (mime: string) =>
  (
    ({
      "image/png": "png",
      "image/jpeg": "jpg",
      "image/webp": "webp",
      "video/mp4": "mp4",
      "audio/mpeg": "mp3",
      "audio/wav": "wav",
      "application/pdf": "pdf",
    }) as Record<string, string>
  )[mime];

export function assetStoragePath(input: Omit<AssetUpload, "bytes">) {
  const extension = extensionFor(input.mimeType);
  if (!extension)
    throw new BrandForgeError(
      "asset_validation",
      `Unsupported MIME type: ${input.mimeType}`,
      false,
      "That file type is not supported.",
    );
  const root = `workspaces/${input.workspaceId}`;
  const suffix = `${Date.now()}-${randomUUID()}.${extension}`;
  if (input.scope === "uploads" || input.scope === "sources")
    return `${root}/brands/${input.brandId}/${input.scope}/${suffix}`;
  if (input.scope === "generated")
    return `${root}/creatives/${input.ownerId}/generated/${suffix}`;
  if (input.scope === "versions")
    return `${root}/creatives/${input.ownerId}/versions/${suffix}`;
  if (input.scope === "campaigns")
    return `${root}/campaigns/${input.ownerId}/${suffix}`;
  return `${root}/exports/${suffix}`;
}

export class SupabaseAssetStorage implements AssetStorage {
  constructor(
    private readonly client: SupabaseClient,
    private readonly bucket = process.env.SUPABASE_ASSET_BUCKET ||
      "brandforge-assets",
  ) {}
  async upload(input: AssetUpload) {
    const path = assetStoragePath(input);
    const { error } = await this.client.storage
      .from(this.bucket)
      .upload(path, input.bytes, {
        contentType: input.mimeType,
        upsert: false,
        cacheControl: "31536000",
      });
    if (error)
      throw new BrandForgeError(
        "asset_validation",
        `Storage upload failed: ${error.message}`,
        false,
        "The asset could not be saved.",
      );
    return { bucket: this.bucket, path };
  }
  async createSignedUrl(path: string, expiresInSeconds = 900) {
    const { data, error } = await this.client.storage
      .from(this.bucket)
      .createSignedUrl(path, Math.min(3600, Math.max(60, expiresInSeconds)));
    if (error || !data?.signedUrl)
      throw new BrandForgeError(
        "asset_validation",
        "Signed URL creation failed.",
        false,
        "The private asset link could not be created.",
      );
    return data.signedUrl;
  }
  async delete(path: string) {
    const { error } = await this.client.storage
      .from(this.bucket)
      .remove([path]);
    if (error)
      throw new BrandForgeError(
        "asset_validation",
        "Storage deletion failed.",
        false,
        "The asset could not be deleted.",
      );
  }
  async copy(from: string, to: string) {
    const { error } = await this.client.storage
      .from(this.bucket)
      .copy(from, to);
    if (error)
      throw new BrandForgeError(
        "asset_validation",
        "Storage copy failed.",
        false,
        "The asset could not be copied.",
      );
  }
  async exists(path: string) {
    const slash = path.lastIndexOf("/");
    const { data, error } = await this.client.storage
      .from(this.bucket)
      .list(path.slice(0, slash), { search: path.slice(slash + 1), limit: 1 });
    return (
      !error &&
      Boolean(
        data?.some((item) => `${path.slice(0, slash)}/${item.name}` === path),
      )
    );
  }
}
