import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

import { layoutToEditableDocument } from "@/lib/creative-editor/document";
import {
  applyHistoryOperations,
  createCreativeEditBatch,
  emptyCreativeEditorHistory,
  nextRedoBatch,
  nextUndoBatch,
  rebuildCreativeEditorHistory,
  recordCreativeEditBatch,
} from "@/lib/creative-editor/history";
import type { CreativeEditOperation } from "@/lib/creative-editor/operations";
import { applyCreativeEditOperation } from "@/lib/creative-editor/operations";
import { resolvePedestalTemplateLayout } from "@/lib/creative-editor/pedestal-resolver";
import {
  creativeEditorRecoveryKey,
  parseCreativeEditorRecovery,
  scheduleCreativeEditorAutosave,
  serializeCreativeEditorRecovery,
} from "@/lib/creative-editor/recovery";

const IDS = {
  document: "50000000-0000-4000-8000-000000000001",
  workspace: "50000000-0000-4000-8000-000000000002",
  brand: "50000000-0000-4000-8000-000000000003",
  project: "50000000-0000-4000-8000-000000000004",
  version: "50000000-0000-4000-8000-000000000005",
  user: "50000000-0000-4000-8000-000000000006",
  product: "50000000-0000-4000-8000-000000000007",
  logo: "50000000-0000-4000-8000-000000000008",
};

let sequence = 100;
function id() {
  sequence += 1;
  return `50000000-0000-4000-8000-${String(sequence).padStart(12, "0")}`;
}

async function workingDocument() {
  const layout = await resolvePedestalTemplateLayout({
    templateVersion: 1,
    format: "INSTAGRAM_PORTRAIT",
    platform: "INSTAGRAM",
    copy: {
      headline: "Reliable edits",
      supportingText: "Autosaved without creating a publish version.",
      cta: "Continue",
      factReferences: [],
    },
    selectedAsset: { id: IDS.product, width: 1200, height: 1200 },
    logoAsset: { id: IDS.logo, width: 300, height: 100 },
    brand: {
      name: "Morrow",
      primaryColour: "#9A422C",
      accentColour: "#D8A56D",
      backgroundColour: "#241A17",
      foregroundColour: "#FFF8F0",
    },
  });
  return layoutToEditableDocument({
    layout,
    id: IDS.document,
    workspaceId: IDS.workspace,
    brandId: IDS.brand,
    projectId: IDS.project,
    baseCreativeVersionId: IDS.version,
    generatedDocumentId: IDS.document,
    createdBy: IDS.user,
    createdAt: "2026-07-29T12:00:00.000Z",
    status: "WORKING",
  });
}

function moveOperation(
  document: Awaited<ReturnType<typeof workingDocument>>,
): CreativeEditOperation {
  const headline = document.layers.find(
    (layer) => layer.semanticRole === "HEADLINE",
  )!;
  return {
    type: "MOVE_LAYER",
    layerId: headline.id,
    previousValue: { x: headline.geometry.x, y: headline.geometry.y },
    requestedValue: { x: headline.geometry.x, y: headline.geometry.y + 5 },
    source: "DIRECT_CANVAS",
    clientOperationId: id(),
  };
}

describe("E4 operation history", () => {
  it("creates inverse operations and applies undo and redo", async () => {
    const before = await workingDocument();
    const operation = moveOperation(before);
    const after = applyCreativeEditOperation(before, operation);
    const original = createCreativeEditBatch({
      id: id(),
      summary: "Move headline",
      operations: [operation],
      before,
      after,
      createdAt: "2026-07-29T12:01:00.000Z",
      idFactory: id,
    });
    const history = recordCreativeEditBatch(
      emptyCreativeEditorHistory(),
      original,
    );
    const undo = nextUndoBatch(history, {
      id: id(),
      createdAt: "2026-07-29T12:02:00.000Z",
    })!;
    const undone = applyHistoryOperations(after, undo.batch.operations);
    expect(undone.layers).toEqual(before.layers);
    expect(undo.batch.source).toBe("UNDO");

    const redo = nextRedoBatch(undo.history, {
      id: id(),
      createdAt: "2026-07-29T12:03:00.000Z",
    })!;
    const redone = applyHistoryOperations(undone, redo.batch.operations);
    expect(redone.layers).toEqual(after.layers);
    expect(redo.batch.relatedBatchId).toBe(original.id);
  });

  it("rebuilds persisted undo state and caps browser history", async () => {
    const before = await workingDocument();
    const operation = moveOperation(before);
    const after = applyCreativeEditOperation(before, operation);
    const original = createCreativeEditBatch({
      id: id(),
      summary: "Move headline",
      operations: [operation],
      before,
      after,
      createdAt: "2026-07-29T12:01:00.000Z",
      idFactory: id,
    });
    const undo = nextUndoBatch(
      recordCreativeEditBatch(emptyCreativeEditorHistory(), original),
      { id: id(), createdAt: "2026-07-29T12:02:00.000Z" },
    )!;
    expect(rebuildCreativeEditorHistory([original, undo.batch]).cursor).toBe(0);

    let history = emptyCreativeEditorHistory();
    for (let index = 0; index < 105; index += 1)
      history = recordCreativeEditBatch(
        history,
        { ...original, id: id(), summary: `Edit ${index}` },
        100,
      );
    expect(history.entries).toHaveLength(100);
    expect(history.cursor).toBe(100);
  });

  it("resets a layer or the complete design from an explicit source", async () => {
    const generated = await workingDocument();
    const firstMove = moveOperation(generated);
    const changed = applyCreativeEditOperation(generated, firstMove);
    const changedHeadline = changed.layers.find(
      (layer) => layer.semanticRole === "HEADLINE",
    )!;
    const resetLayer: CreativeEditOperation = {
      type: "RESET_LAYER",
      layerId: changedHeadline.id,
      previousValue: changedHeadline,
      requestedValue: "GENERATED_DOCUMENT",
      source: "DIRECT_CONTROL",
      clientOperationId: id(),
    };
    const layerReset = applyCreativeEditOperation(changed, resetLayer, {
      resetDocument: generated,
    });
    expect(layerReset.layers).toEqual(generated.layers);

    const headline = generated.layers.find(
      (layer) => layer.semanticRole === "HEADLINE",
    )!;
    const supporting = generated.layers.find(
      (layer) => layer.semanticRole === "BODY_TEXT",
    )!;
    const twiceChanged = applyCreativeEditOperation(
      changed,
      {
        type: "MOVE_LAYER",
        layerId: supporting.id,
        previousValue: {
          x: supporting.geometry.x,
          y: supporting.geometry.y,
        },
        requestedValue: {
          x: supporting.geometry.x,
          y: supporting.geometry.y + 5,
        },
        source: "DIRECT_CANVAS",
        clientOperationId: id(),
      },
    );
    const resetOperations: CreativeEditOperation[] = [headline, supporting].map(
      (original) => {
        const current = twiceChanged.layers.find(
          (layer) => layer.id === original.id,
        )!;
        return {
          type: "RESET_LAYER",
          layerId: current.id,
          previousValue: current,
          requestedValue: "SAVED_VERSION",
          source: "DIRECT_CONTROL",
          clientOperationId: id(),
        };
      },
    );
    const designReset = resetOperations.reduce(
      (document, operation) =>
        applyCreativeEditOperation(document, operation, {
          resetDocument: generated,
        }),
      twiceChanged,
    );
    expect(designReset.layers).toEqual(generated.layers);
  });
});

describe("E4 recovery and persistence boundary", () => {
  it("round-trips temporary recovery without signed preview URLs", async () => {
    const before = await workingDocument();
    const operation = moveOperation(before);
    const after = applyCreativeEditOperation(before, operation);
    const batch = createCreativeEditBatch({
      id: id(),
      summary: "Move headline",
      operations: [operation],
      before,
      after,
      createdAt: "2026-07-29T12:01:00.000Z",
      idFactory: id,
    });
    const serialized = serializeCreativeEditorRecovery({
      document: after,
      expectedRevision: 0,
      batches: [batch],
      savedAt: "2026-07-29T12:02:00.000Z",
    });
    expect(serialized).not.toContain("signed");
    expect(parseCreativeEditorRecovery(serialized)?.document.layers).toEqual(
      after.layers,
    );
    expect(creativeEditorRecoveryKey(before.id)).toContain(before.id);
  });

  it("debounces autosave work", () => {
    vi.useFakeTimers();
    const save = vi.fn();
    const cancel = scheduleCreativeEditorAutosave(save, 900);
    vi.advanceTimersByTime(899);
    expect(save).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(save).toHaveBeenCalledOnce();
    cancel();
    vi.useRealTimers();
  });

  it("defines atomic compare-and-swap, idempotency and tenant history", () => {
    const migration = readFileSync(
      path.resolve(
        process.cwd(),
        "supabase/migrations/202607290014_creative_editor_autosave.sql",
      ),
      "utf8",
    );
    expect(migration).toContain("creative_edit_operation_batches");
    expect(migration).toContain("and revision = p_expected_revision");
    expect(migration).toContain("EDITABLE_DOCUMENT_CONFLICT");
    expect(migration).toContain(
      "duplicate_batch_count = supplied_batch_count",
    );
    expect(migration).toContain("creative_edit_batch_tenant_mismatch");
    expect(migration).not.toContain("insert into public.creative_versions");
  });

  it("keeps autosave server-gated and preserves conflicts", () => {
    const route = readFileSync(
      path.resolve(
        process.cwd(),
        "app/api/creative-editor/autosave/route.ts",
      ),
      "utf8",
    );
    expect(route).toContain("isCreativeEditorAutosaveEnabled");
    expect(route).toContain("status: 409");
    expect(route).toContain("applyHistoryOperations");
    expect(route).not.toContain("persistGeneratedCreativeVersion");
    const shell = readFileSync(
      path.resolve(
        process.cwd(),
        "components/creative-editor/creative-editor-shell.tsx",
      ),
      "utf8",
    );
    expect(shell).toContain('"beforeunload"');
    expect(shell).toContain('"online"');
    expect(shell).toContain("pendingBatchesRef");
  });
});
