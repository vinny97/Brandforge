import "server-only";

import {
  finalizeCredits,
  reserveCredits,
  reverseCredits,
} from "@/lib/billing/credits";
import {
  creativeModeCreditAction,
  type CreditAction,
} from "@/lib/billing/credit-costs";
import { dispatchGenerationJob } from "@/lib/jobs/dispatch-generation-job";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { TikTokSlideshowVisualMode } from "@/lib/creatives/tiktok-slideshow/types";

export type QueuedGenerationInput = {
  mode:
    | "INITIAL"
    | "EDIT"
    | "REGENERATE_COPY"
    | "REGENERATE_VISUAL"
    | "REGENERATE_ALL"
    | "RESTORE";
  editedBrief?: unknown;
  editIntent?: "COPY" | "DESIGN" | "COLOURS";
  editInstructions?: string;
  requestedTemplateId?: string;
  requestedSourceAssetId?: string;
  requestedImageModel?: string;
  requestedSlideshowTemplateId?: string;
  requestedSlideshowVisualMode?: TikTokSlideshowVisualMode;
  restoreVersionId?: string;
  campaignExecutionSlotId?: string;
};

export async function enqueueCreativeGeneration(input: {
  projectId: string;
  workspaceId: string;
  userId: string;
  idempotencyKey: string;
  payload: QueuedGenerationInput;
  creditAction?: CreditAction | null;
}) {
  const admin = createSupabaseAdminClient();
  const action =
    input.creditAction === undefined
      ? creativeModeCreditAction(input.payload.mode)
      : input.creditAction;
  if (action)
    await reserveCredits({
      workspaceId: input.workspaceId,
      userId: input.userId,
      action,
      idempotencyKey: input.idempotencyKey,
      contentItemId: input.projectId,
      metadata: { mode: input.payload.mode },
    });
  const { data: job, error } = await admin
    .from("generation_jobs")
    .insert({
      workspace_id: input.workspaceId,
      project_id: input.projectId,
      job_type: "CREATIVE_PLANNING",
      status: "QUEUED",
      idempotency_key: input.idempotencyKey,
      input_payload: {
        ...input.payload,
        userId: input.userId,
      },
      next_attempt_at: new Date().toISOString(),
    })
    .select("id")
    .single();
  if (error) {
    if (action)
      await reverseCredits(input.idempotencyKey, "Generation was not queued.");
    throw error;
  }
  if (!action) await finalizeCredits(input.idempotencyKey);
  const projectUpdate = await admin
    .from("creative_projects")
    .update({ status: "QUEUED" })
    .eq("id", input.projectId)
    .eq("workspace_id", input.workspaceId);
  if (projectUpdate.error) throw projectUpdate.error;
  await dispatchGenerationJob({
    jobId: job.id,
    jobType: "CREATIVE_PLANNING",
  });
  return { jobId: job.id };
}
