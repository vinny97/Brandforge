import "server-only";
import { randomUUID } from "node:crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { SupabaseAssetStorage } from "@/lib/storage/supabase";
import type { CapturedPageScreenshot } from "./types";

export async function persistCapturedPageScreenshot(input: {
  workspaceId: string;
  brandId: string;
  projectId?: string;
  capture: CapturedPageScreenshot;
  approvedByUser: boolean;
}) {
  const assetId = randomUUID();
  const stored = await new SupabaseAssetStorage().upload({
    workspaceId: input.workspaceId,
    brandId: input.projectId ? undefined : input.brandId,
    projectId: input.projectId,
    assetId,
    kind: "generated",
    bytes: input.capture.bytes,
    mimeType: input.capture.mimeType,
    fileName:
      input.capture.mimeType === "image/jpeg"
        ? ".jpg"
        : input.capture.mimeType === "image/webp"
          ? ".webp"
          : ".png",
  });
  const { error } = await createSupabaseAdminClient()
    .from("assets")
    .insert({
      id: assetId,
      workspace_id: input.workspaceId,
      brand_id: input.brandId,
      type: "SCREENSHOT",
      source: "WEBSITE_IMPORT",
      storage_bucket: stored.bucket,
      storage_path: stored.path,
      mime_type: input.capture.mimeType,
      width: input.capture.width,
      height: input.capture.height,
      file_size_bytes: input.capture.bytes.byteLength,
      approval_status: input.approvedByUser ? "APPROVED" : "PENDING",
      eligibility_status: input.approvedByUser
        ? "READY_TO_USE"
        : "NEEDS_REVIEW",
      metadata: {
        sourceType: "website_capture",
        sourceUrl: input.capture.sourceUrl,
        capturedAt: input.capture.capturedAt,
        pageTitle: input.capture.pageTitle ?? null,
        captureProvider: "firecrawl_browser",
      },
    });
  if (error) throw error;
  return {
    assetId,
    approvalStatus: input.approvedByUser ? "APPROVED" : "PENDING",
  };
}
