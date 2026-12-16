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
}) {
  const idempotencyKey = autopilotGenerationJobKey(input.postIdempotencyKey);
  try {
    await reserveCredits({
      workspaceId: input.workspaceId,
      userId: input.userId,
      action: "SINGLE_IMAGE_POST",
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
      },
      next_attempt_at: new Date().toISOString(),
    });
  if (!error || error.code === "23505")
    return { status: "QUEUED" as const, idempotencyKey };

  await reverseCredits(idempotencyKey, "Autopilot generation was not queued.");
  throw error;
}
