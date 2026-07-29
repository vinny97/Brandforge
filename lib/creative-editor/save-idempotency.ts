import { createHash } from "node:crypto";

export const CREATIVE_EDITOR_SAVE_ACTION_VERSION = "editor-save-v1";

export function creativeEditorSaveIdempotencyKey(input: {
  projectId: string;
  workingDocumentId: string;
  revision: number;
  visualChecksum: string;
}) {
  const digest = createHash("sha256")
    .update(
      [
        CREATIVE_EDITOR_SAVE_ACTION_VERSION,
        input.projectId,
        input.workingDocumentId,
        String(input.revision),
        input.visualChecksum,
      ].join(":"),
    )
    .digest("hex");
  return `${CREATIVE_EDITOR_SAVE_ACTION_VERSION}:${digest}`;
}
