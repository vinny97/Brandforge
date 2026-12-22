import "server-only";
import {
  InsufficientCreditsError,
  reserveCredits,
  reverseCredits,
} from "@/lib/billing/credits";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export function autopilotGenerationJobKey(postIdempotencyKey: string) {
  return `autopilot-variant:${postIdempotencyKey}`;
}

export async function reserveAndQueueAutopilotGeneration(input: {
  workspaceId: string;
  brandId: string;
  projectId: string;
  userId: string;
  planId: string;
  provider: string;
  postIdempotencyKey: string;
  /**
   * Backend-set image model override for the batch (never user-facing).
   * Autopilot passes the Modal GPU model so weekly batch visuals are
   * generated on our own GPU fleet. See lib/ai-media/auto-routing.ts.
   */
  requestedImageModel?: string;
  requestedSlideshowTemplateId?: string;
  requestedSlideshowVisualMode?:
    | "native_tiktok"
    | "branded_editorial"
    | "bold_contrast"
    | "product_showcase";
  creditAction?: "SINGLE_IMAGE_POST" | "CAROUSEL_GENERATION";
}) {
  const idempotencyKey = autopilotGenerationJobKey(input.postIdempotencyKey);
  try {
    await reserveCredits({
      workspaceId: input.workspaceId,
      userId: input.userId,
      action: input.creditAction ?? "SINGLE_IMAGE_POST",
      idempotencyKey,
      contentItemId: input.projectId,
      metadata: {
        autopilotPlanId: input.planId,
        provider: input.provider,
        projectId: input.projectId,
      },
    });
  } catch (error) {
    if (
      error instanceof InsufficientCreditsError ||
      (error instanceof Error &&
        error.message === "INTERNAL_TEST_CREDITS_EXHAUSTED")
    )
      return { status: "CREDIT_BLOCKED" as const, idempotencyKey };
    throw error;
  }

  const { error } = await createSupabaseAdminClient()
    .from("generation_jobs")
    .insert({
      workspace_id: input.workspaceId,
      brand_id: input.brandId,
      project_id: input.projectId,
      job_type: "CREATIVE_PLANNING",
      status: "QUEUED",
      idempotency_key: idempotencyKey,
      input_payload: {
        userId: input.userId,
        mode: "INITIAL",
        autopilotPlanId: input.planId,
        provider: input.provider,
        ...(input.requestedImageModel
          ? { requestedImageModel: input.requestedImageModel }
          : {}),
        ...(input.requestedSlideshowTemplateId
          ? {
              requestedSlideshowTemplateId: input.requestedSlideshowTemplateId,
            }
          : {}),
        ...(input.requestedSlideshowVisualMode
          ? {
              requestedSlideshowVisualMode: input.requestedSlideshowVisualMode,
            }
          : {}),
      },
      next_attempt_at: new Date().toISOString(),
    });
  if (!error || error.code === "23505")
    return { status: "QUEUED" as const, idempotencyKey };

  await reverseCredits(idempotencyKey, "Autopilot generation was not queued.");
  throw error;
}
