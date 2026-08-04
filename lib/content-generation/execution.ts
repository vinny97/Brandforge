import "server-only";

import { enqueueCreativeGeneration } from "@/lib/creatives/generation-queue";
import type { CreditAction } from "@/lib/billing/credit-costs";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { ContentGenerationMode } from "./types";

export type GenerationExecutionMode = ContentGenerationMode;

/**
 * Shared infrastructure helper for Manual / Autopilot / Campaign renders.
 * Mode-specific orchestration stays outside; credit/queue/idempotency is centralised.
 */
export async function createGenerationExecution(input: {
  workspaceId: string;
  brandId: string;
  projectId: string;
  userId: string;
  mode: GenerationExecutionMode;
  idempotencyKey: string;
  creditAction?: CreditAction | null;
  conceptCount?: number;
  renderCount?: number;
  selectedConceptId?: string;
  deferredAiMedia?: boolean;
  payload: Parameters<typeof enqueueCreativeGeneration>[0]["payload"];
  metadata?: Record<string, unknown>;
}) {
  const queued = await enqueueCreativeGeneration({
    projectId: input.projectId,
    workspaceId: input.workspaceId,
    userId: input.userId,
    idempotencyKey: input.idempotencyKey,
    creditAction: input.creditAction,
    payload: {
      ...input.payload,
      // Provider attribution and concept context travel with the job.
      ...(input.metadata
        ? {
            executionMetadata: {
              contentGenerationMode: input.mode,
              conceptCount: input.conceptCount ?? 1,
              renderCount: input.renderCount ?? 1,
              selectedConceptId: input.selectedConceptId ?? null,
              deferredAiMedia: input.deferredAiMedia ?? true,
              ...input.metadata,
            },
          }
        : {}),
    } as Parameters<typeof enqueueCreativeGeneration>[0]["payload"],
  });

  // Best-effort usage analytics — never fail generation.
  try {
    await createSupabaseAdminClient().from("usage_events").insert({
      workspace_id: input.workspaceId,
      user_id: input.userId,
      event_type: "CONTENT_RENDER_QUEUED",
      quantity: input.renderCount ?? 1,
      metadata: {
        mode: input.mode,
        project_id: input.projectId,
        brand_id: input.brandId,
        job_id: queued.jobId,
        concept_count: input.conceptCount ?? 1,
        render_count: input.renderCount ?? 1,
        selected_concept_id: input.selectedConceptId ?? null,
        deferred_ai_media: input.deferredAiMedia ?? true,
      },
    });
  } catch {
    // ignore analytics failures
  }

  return queued;
}

export async function recordContentGenerationAnalytics(input: {
  workspaceId: string;
  userId?: string | null;
  eventType: string;
  metadata?: Record<string, unknown>;
}) {
  try {
    await createSupabaseAdminClient().from("usage_events").insert({
      workspace_id: input.workspaceId,
      user_id: input.userId ?? null,
      event_type: input.eventType,
      quantity: 1,
      metadata: input.metadata ?? {},
    });
  } catch {
    // never break generation
  }
}
