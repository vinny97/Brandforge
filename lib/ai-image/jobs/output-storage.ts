import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getServerEnvironment } from "@/lib/config/env";
import { riverflowError } from "../errors";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MIME_EXTENSION = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
} as const;

export const MAX_PERSISTED_AI_IMAGE_BYTES = 20 * 1024 * 1024;

export function buildRiverflowOutputPath(input: {
  workspaceId: string;
  brandId: string;
  generationId: string;
  candidateIndex: number;
  mimeType: keyof typeof MIME_EXTENSION;
}) {
  if (
    !UUID.test(input.workspaceId) ||
    !UUID.test(input.brandId) ||
    !UUID.test(input.generationId) ||
    !Number.isInteger(input.candidateIndex) ||
    input.candidateIndex < 0 ||
    input.candidateIndex > 20
  )
    throw riverflowError(
      "OUTPUT_STORAGE_FAILED",
      "The generated image storage path was invalid.",
    );
  return `workspaces/${input.workspaceId}/brands/${input.brandId}/ai-generated/${input.generationId}/${input.candidateIndex}.${MIME_EXTENSION[input.mimeType]}`;
}

export type RiverflowOutputStorage = {
  store(input: {
    workspaceId: string;
    brandId: string;
    generationId: string;
    candidateIndex: number;
    bytes: Uint8Array;
    mimeType: keyof typeof MIME_EXTENSION;
  }): Promise<{
    bucket: string;
    path: string;
    alreadyExisted?: boolean;
  }>;
};

export class SupabaseRiverflowOutputStorage implements RiverflowOutputStorage {
  private readonly bucket: string;

  constructor(
    private readonly database = createSupabaseAdminClient(),
    bucket = getServerEnvironment().SUPABASE_ASSET_BUCKET,
  ) {
    this.bucket = bucket;
  }

  async store(input: Parameters<RiverflowOutputStorage["store"]>[0]) {
    if (!MIME_EXTENSION[input.mimeType] || !input.bytes.byteLength)
      throw riverflowError(
        "OUTPUT_STORAGE_FAILED",
        "The generated image could not be stored safely.",
      );
    if (input.bytes.byteLength > MAX_PERSISTED_AI_IMAGE_BYTES)
      throw riverflowError(
        "OUTPUT_TOO_LARGE",
        "The generated image exceeded the private storage limit.",
      );
    const path = buildRiverflowOutputPath(input);
    const { error } = await this.database.storage
      .from(this.bucket)
      .upload(path, input.bytes, {
        contentType: input.mimeType,
        upsert: false,
        cacheControl: "31536000",
      });
    if (!error) return { bucket: this.bucket, path };
    if (/already exists|duplicate/i.test(error.message))
      return { bucket: this.bucket, path, alreadyExisted: true };
    throw riverflowError(
      "OUTPUT_STORAGE_FAILED",
      "The generated image could not be stored in private storage.",
      { retryable: true },
    );
  }
}
