import "server-only";

import { createHash, randomUUID } from "node:crypto";

import { finalizeCredits, reserveCredits, reverseCredits } from "@/lib/billing/credits";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { SupabaseAssetStorage } from "@/lib/storage/supabase";

import {
  aiSupportingVisualProvenance,
  evaluateAiSupportingVisualRequest,
  type AiSupportingVisualRequest,
  type AiSupportingVisualCategory,
} from "./ai-supporting-visual-policy";

export type AiSupportingVisualProvider = {
  generate(input: { prompt: string; width: number; height: number; idempotencyKey: string }): Promise<{
    bytes: Uint8Array;
    mimeType: "image/png" | "image/jpeg" | "image/webp";
    width: number;
    height: number;
    provider: string;
    model: string;
  }>;
};

/**
 * This service deliberately persists every AI supporting visual as PENDING.
 * It cannot enter normal asset selection until a user approves it.
 */
export async function generateAiSupportingVisual(input: AiSupportingVisualRequest & {
  workspaceId: string;
  brandId: string;
  projectId: string;
  userId: string;
  idempotencyKey: string;
  width: number;
  height: number;
  provider: AiSupportingVisualProvider;
}) {
  const policy = evaluateAiSupportingVisualRequest(input);
  if (!policy.allowed) throw new Error(policy.message);
  const category = input.category as AiSupportingVisualCategory;
  await reserveCredits({
    workspaceId: input.workspaceId,
    userId: input.userId,
    action: policy.creditAction,
    idempotencyKey: input.idempotencyKey,
    contentItemId: input.projectId,
    metadata: { source: "AI_SUPPORTING_VISUAL", category: input.category },
  });
  try {
    const generated = await input.provider.generate({
      prompt: policy.prompt,
      width: input.width,
      height: input.height,
      idempotencyKey: input.idempotencyKey,
    });
    const assetId = randomUUID();
    const stored = await new SupabaseAssetStorage().upload({
      workspaceId: input.workspaceId,
      projectId: input.projectId,
      assetId,
      kind: "generated",
      bytes: Buffer.from(generated.bytes),
      mimeType: generated.mimeType,
      fileName: generated.mimeType === "image/jpeg" ? ".jpg" : generated.mimeType === "image/webp" ? ".webp" : ".png",
    });
    const promptHash = createHash("sha256").update(policy.prompt).digest("hex");
    const { error } = await createSupabaseAdminClient().from("assets").insert({
      id: assetId,
      workspace_id: input.workspaceId,
      brand_id: input.brandId,
      type: "GENERATED_IMAGE",
      source: "AI_GENERATED",
      storage_bucket: stored.bucket,
      storage_path: stored.path,
      mime_type: generated.mimeType,
      width: generated.width,
      height: generated.height,
      file_size_bytes: generated.bytes.byteLength,
      approval_status: policy.approvalStatus,
      eligibility_status: "NEEDS_REVIEW",
      metadata: aiSupportingVisualProvenance({
        category,
        provider: generated.provider,
        model: generated.model,
        promptHash,
      }),
    });
    if (error) throw error;
    await finalizeCredits(input.idempotencyKey);
    return { assetId, approvalStatus: policy.approvalStatus, provenance: "AI_SUPPORTING_VISUAL" as const };
  } catch (error) {
    await reverseCredits(input.idempotencyKey, "AI supporting visual generation failed.");
    throw error;
  }
}
