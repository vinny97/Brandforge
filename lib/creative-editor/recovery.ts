import { z } from "zod";

import { editableCreativeDocumentSchema } from "./contracts";
import { creativeEditBatchSchema } from "./history";

export const CREATIVE_EDITOR_AUTOSAVE_DEBOUNCE_MS = 900;

const recoverySchema = z
  .object({
    document: editableCreativeDocumentSchema,
    expectedRevision: z.number().int().nonnegative(),
    batches: z.array(creativeEditBatchSchema).min(1).max(100),
    savedAt: z.string().datetime(),
  })
  .strict();

export type CreativeEditorRecovery = z.infer<typeof recoverySchema>;

export function creativeEditorRecoveryKey(documentId: string) {
  return `brandforge:creative-editor:recovery:${documentId}`;
}

export function parseCreativeEditorRecovery(raw: string | null) {
  if (!raw) return null;
  try {
    return recoverySchema.parse(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function serializeCreativeEditorRecovery(
  recovery: CreativeEditorRecovery,
) {
  return JSON.stringify(recoverySchema.parse(recovery));
}

export function scheduleCreativeEditorAutosave(
  callback: () => void,
  delay = CREATIVE_EDITOR_AUTOSAVE_DEBOUNCE_MS,
) {
  const timer = setTimeout(callback, delay);
  return () => clearTimeout(timer);
}
