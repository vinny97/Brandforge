import { z } from "zod";

import {
  editableCreativeDocumentSchema,
  type EditableCreativeDocumentV1,
  type EditableCreativeLayerV1,
} from "./contracts";
import {
  applyCreativeEditBatch,
  creativeEditOperationSchema,
  type CreativeEditOperation,
} from "./operations";

export const CREATIVE_EDITOR_HISTORY_LIMIT = 100;

export const creativeEditBatchSources = [
  "DIRECT",
  "UNDO",
  "REDO",
  "RESET_LAYER",
  "RESET_DOCUMENT",
] as const;

export const creativeEditBatchSchema = z
  .object({
    id: z.string().uuid(),
    source: z.enum(creativeEditBatchSources),
    relatedBatchId: z.string().uuid().optional(),
    summary: z.string().trim().min(1).max(240),
    operations: z.array(creativeEditOperationSchema).min(1).max(100),
    inverseOperations: z.array(creativeEditOperationSchema).min(1).max(100),
    createdAt: z.string().datetime(),
    resultingRevision: z.number().int().positive().optional(),
  })
  .strict();

export type CreativeEditBatch = z.infer<typeof creativeEditBatchSchema>;

export type CreativeEditorHistory = {
  entries: CreativeEditBatch[];
  cursor: number;
};

function same(left: unknown, right: unknown) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function changedLayers(
  before: EditableCreativeDocumentV1,
  after: EditableCreativeDocumentV1,
) {
  return before.layers.flatMap((beforeLayer) => {
    const afterLayer = after.layers.find(
      (layer) => layer.id === beforeLayer.id,
    );
    return afterLayer && !same(beforeLayer, afterLayer)
      ? [{ before: beforeLayer, after: afterLayer }]
      : [];
  });
}

function visualDocument(document: EditableCreativeDocumentV1) {
  return {
    schemaVersion: document.schemaVersion,
    template: document.template,
    format: document.format,
    brandTokens: document.brandTokens,
    layers: document.layers,
    policy: document.policy,
    sourceAssetIds: document.sourceAssetIds,
  };
}

function restoreOperation(
  previousValue: EditableCreativeLayerV1,
  requestedValue: EditableCreativeLayerV1,
  idFactory: () => string,
): CreativeEditOperation {
  return {
    type: "RESTORE_LAYER",
    layerId: previousValue.id,
    previousValue: structuredClone(previousValue),
    requestedValue: structuredClone(requestedValue),
    source: "SYSTEM",
    clientOperationId: idFactory(),
  };
}

export function createCreativeEditBatch(input: {
  id: string;
  source?: "DIRECT" | "RESET_LAYER" | "RESET_DOCUMENT";
  summary: string;
  operations: CreativeEditOperation[];
  before: EditableCreativeDocumentV1;
  after: EditableCreativeDocumentV1;
  createdAt: string;
  idFactory: () => string;
}) {
  const changes = changedLayers(input.before, input.after);
  const documentRestore = input.operations.find(
    (operation) => operation.type === "RESTORE_DOCUMENT",
  );
  if (!changes.length && !documentRestore)
    throw new Error("An edit batch must change the document.");
  return creativeEditBatchSchema.parse({
    id: input.id,
    source: input.source ?? "DIRECT",
    summary: input.summary,
    operations: input.operations,
    inverseOperations: documentRestore
      ? [
          {
            type: "RESTORE_DOCUMENT",
            layerId: input.before.id,
            previousValue: visualDocument(input.after),
            requestedValue: visualDocument(input.before),
            source: "SYSTEM",
            clientOperationId: input.idFactory(),
          },
        ]
      : changes
          .slice()
          .reverse()
          .map(({ before, after }) =>
            restoreOperation(after, before, input.idFactory),
          ),
    createdAt: input.createdAt,
  });
}

export function applyHistoryOperations(
  document: EditableCreativeDocumentV1,
  operations: CreativeEditOperation[],
) {
  return editableCreativeDocumentSchema.parse(
    applyCreativeEditBatch({ document, operations }),
  );
}

export function invertRestoreOperations(
  operations: CreativeEditOperation[],
  idFactory: () => string,
) {
  return operations
    .slice()
    .reverse()
    .map((operation) => {
      if (operation.type === "RESTORE_DOCUMENT")
        return {
          ...operation,
          previousValue: operation.requestedValue,
          requestedValue: operation.previousValue,
          clientOperationId: idFactory(),
        };
      if (operation.type !== "RESTORE_LAYER")
        throw new Error("History inverses must restore complete layers.");
      return restoreOperation(
        operation.requestedValue,
        operation.previousValue,
        idFactory,
      );
    });
}

export function emptyCreativeEditorHistory(): CreativeEditorHistory {
  return { entries: [], cursor: 0 };
}

export function recordCreativeEditBatch(
  history: CreativeEditorHistory,
  batch: CreativeEditBatch,
  limit = CREATIVE_EDITOR_HISTORY_LIMIT,
): CreativeEditorHistory {
  const entries = [
    ...history.entries.slice(0, history.cursor),
    creativeEditBatchSchema.parse(batch),
  ].slice(-limit);
  return { entries, cursor: entries.length };
}

export function nextUndoBatch(
  history: CreativeEditorHistory,
  input: { id: string; createdAt: string },
) {
  if (history.cursor <= 0) return null;
  const target = history.entries[history.cursor - 1]!;
  return {
    history: { ...history, cursor: history.cursor - 1 },
    target,
    batch: creativeEditBatchSchema.parse({
      id: input.id,
      source: "UNDO",
      relatedBatchId: target.id,
      summary: `Undo: ${target.summary}`,
      operations: target.inverseOperations,
      inverseOperations: invertRestoreOperations(target.inverseOperations, () =>
        crypto.randomUUID(),
      ),
      createdAt: input.createdAt,
    }),
  };
}

export function nextRedoBatch(
  history: CreativeEditorHistory,
  input: { id: string; createdAt: string },
) {
  if (history.cursor >= history.entries.length) return null;
  const target = history.entries[history.cursor]!;
  const operations = invertRestoreOperations(target.inverseOperations, () =>
    crypto.randomUUID(),
  );
  return {
    history: { ...history, cursor: history.cursor + 1 },
    target,
    batch: creativeEditBatchSchema.parse({
      id: input.id,
      source: "REDO",
      relatedBatchId: target.id,
      summary: `Redo: ${target.summary}`,
      operations,
      inverseOperations: target.inverseOperations,
      createdAt: input.createdAt,
    }),
  };
}

export function rebuildCreativeEditorHistory(
  rawBatches: CreativeEditBatch[],
  limit = CREATIVE_EDITOR_HISTORY_LIMIT,
) {
  let history = emptyCreativeEditorHistory();
  for (const rawBatch of rawBatches) {
    const batch = creativeEditBatchSchema.parse(rawBatch);
    if (batch.source === "UNDO") {
      const index = history.entries.findIndex(
        (entry) => entry.id === batch.relatedBatchId,
      );
      if (index >= 0) history = { ...history, cursor: index };
    } else if (batch.source === "REDO") {
      const index = history.entries.findIndex(
        (entry) => entry.id === batch.relatedBatchId,
      );
      if (index >= 0) history = { ...history, cursor: index + 1 };
    } else {
      history = recordCreativeEditBatch(history, batch, limit);
    }
  }
  return history;
}
