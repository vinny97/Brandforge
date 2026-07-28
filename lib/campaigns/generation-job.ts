import "server-only";

import {
  InsufficientCreditsError,
  reserveCredits,
  reverseCredits,
} from "@/lib/billing/credits";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export function campaignGenerationJobKey(slotId: string) {
  return `campaign-slot-generation:${slotId}`;
}

export async function reserveAndQueueCampaignGeneration(input: {
  workspaceId: string;
  brandId: string;
  projectId: string;
  userId: string;
  campaignChannelId: string;
  slotId: string;
  provider: string;
}) {
  const idempotencyKey = campaignGenerationJobKey(input.slotId);
  try {
    await reserveCredits({
      workspaceId: input.workspaceId,
      userId: input.userId,
      action: "SINGLE_IMAGE_POST",
      idempotencyKey,
      contentItemId: input.projectId,
      metadata: {
        campaignExecutionSlotId: input.slotId,
        campaignChannelId: input.campaignChannelId,
        provider: input.provider,
        projectId: input.projectId,
      },
    });
  } catch (error) {
    if (error instanceof InsufficientCreditsError)
      return { status: "CREDIT_BLOCKED" as const, idempotencyKey };
    throw error;
  }

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("generation_jobs")
    .insert({
      workspace_id: input.workspaceId,
      brand_id: input.brandId,
      project_id: input.projectId,
      campaign_channel_id: input.campaignChannelId,
      job_type: "CREATIVE_PLANNING",
      status: "QUEUED",
      idempotency_key: idempotencyKey,
      input_payload: {
        userId: input.userId,
        mode: "INITIAL",
        campaignExecutionSlotId: input.slotId,
        provider: input.provider,
      },
      next_attempt_at: new Date().toISOString(),
    })
    .select("id")
    .single();
  if (!error)
    return { status: "QUEUED" as const, idempotencyKey, jobId: data.id };
  if (error.code === "23505") {
    const { data: existing, error: existingError } = await admin
      .from("generation_jobs")
      .select("id")
      .eq("idempotency_key", idempotencyKey)
      .single();
    if (existingError) throw existingError;
    return { status: "QUEUED" as const, idempotencyKey, jobId: existing.id };
  }
  await reverseCredits(idempotencyKey, "Campaign generation was not queued.");
  throw error;
}
