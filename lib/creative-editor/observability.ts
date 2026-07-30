import "server-only";

import { z } from "zod";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const creativeEditorEventTypes = [
  "creative_editor_opened",
  "creative_editor_closed",
  "creative_layer_selected",
  "creative_layer_moved",
  "creative_layer_resized",
  "creative_text_updated",
  "creative_image_replaced",
  "creative_crop_updated",
  "creative_autosave_started",
  "creative_autosave_completed",
  "creative_autosave_failed",
  "creative_conflict_detected",
  "creative_undo",
  "creative_redo",
  "creative_reset",
  "creative_save_started",
  "creative_version_saved",
  "creative_render_failed",
  "creative_qa_failed",
  "creative_chat_instruction_sent",
  "creative_chat_plan_applied",
  "localized_edit_started",
  "localized_edit_completed",
  "localized_edit_failed",
  "creative_version_selected_for_post",
] as const;

const metadataSchema = z
  .object({
    templateId: z.string().max(120).optional(),
    layerRole: z.string().max(80).optional(),
    operationType: z.string().max(80).optional(),
    durationMs: z.number().int().min(0).max(300_000).optional(),
    qaStatus: z.enum(["PASSED", "FAILED", "NOT_RECORDED"]).optional(),
    failureCode: z.string().max(120).optional(),
    featureCohort: z.string().max(120).optional(),
  })
  .strict();

export const creativeEditorEventSchema = z
  .object({
    eventType: z.enum(creativeEditorEventTypes),
    workspaceId: z.string().uuid(),
    brandId: z.string().uuid().optional(),
    projectId: z.string().uuid().optional(),
    documentId: z.string().uuid().optional(),
    creativeVersionId: z.string().uuid().optional(),
    metadata: metadataSchema.default({}),
  })
  .strict()
  .superRefine((event, context) => {
    if (
      (event.documentId || event.creativeVersionId || event.brandId) &&
      !event.projectId
    )
      context.addIssue({
        code: "custom",
        message: "Project identity is required for related editor records.",
      });
  });

export async function recordCreativeEditorEvent(
  input: z.input<typeof creativeEditorEventSchema>,
) {
  const event = creativeEditorEventSchema.parse(input);
  const { error } = await createSupabaseAdminClient()
    .from("creative_editor_events")
    .insert({
      workspace_id: event.workspaceId,
      brand_id: event.brandId ?? null,
      project_id: event.projectId ?? null,
      document_id: event.documentId ?? null,
      creative_version_id: event.creativeVersionId ?? null,
      event_type: event.eventType,
      metadata: event.metadata,
    });
  if (error) throw error;
}
