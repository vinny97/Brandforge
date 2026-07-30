"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { X } from "lucide-react";

import {
  editableCreativeDocumentSchema,
  type EditableCreativeDocumentV1,
  type EditableCreativeLayerV1,
} from "@/lib/creative-editor/contracts";
import type { CreativeEditorEligibility } from "@/lib/creative-editor/eligibility";
import type { CreativeEditorLaunchContext } from "@/lib/creative-editor/launch-context";
import type {
  EditorAssetOption,
  ReadonlyCreativeEditorPayload,
} from "@/lib/creative-editor/fabric/types";
import {
  applyHistoryOperations,
  createCreativeEditBatch,
  nextRedoBatch,
  nextUndoBatch,
  rebuildCreativeEditorHistory,
  recordCreativeEditBatch,
  type CreativeEditBatch,
  type CreativeEditorHistory,
} from "@/lib/creative-editor/history";
import {
  applyCreativeEditBatch,
  applyCreativeEditOperation,
  CreativeEditError,
  type CreativeEditContext,
  type CreativeEditOperation,
  type TextFitResult,
} from "@/lib/creative-editor/operations";
import {
  creativeEditorRecoveryKey,
  parseCreativeEditorRecovery,
  scheduleCreativeEditorAutosave,
  serializeCreativeEditorRecovery,
  type CreativeEditorRecovery,
} from "@/lib/creative-editor/recovery";
import { Button } from "@/components/ui/button";

import {
  CreativeCanvas,
  type CreativeCanvasHandle,
  type DirectCanvasTransform,
} from "./creative-canvas";
import { EditorChatPanel, type EditorChatResponse } from "./editor-chat-panel";
import { EditorSidebar } from "./editor-sidebar";
import { EditorToolbar } from "./editor-toolbar";
import { EditorVersionHistory } from "./editor-version-history";
import { LayerPanel } from "./layer-panel";
import { LocalizedMaskEditor } from "./localized-mask-editor";
import { MobileEditorTabs, type MobileEditorTab } from "./mobile-editor-tabs";

function operationId() {
  return crypto.randomUUID();
}

type EditorSaveState =
  | "SAVED"
  | "DIRTY"
  | "SAVING"
  | "OFFLINE"
  | "FAILED"
  | "CONFLICT";

function operationSummary(operation: CreativeEditOperation) {
  const names: Record<CreativeEditOperation["type"], string> = {
    MOVE_LAYER: "Move layer",
    RESIZE_LAYER: "Resize layer",
    ROTATE_LAYER: "Rotate layer",
    UPDATE_TEXT: "Edit text",
    CHANGE_FONT: "Change font",
    CHANGE_COLOUR: "Change colour",
    REPLACE_IMAGE: "Replace image",
    SET_CROP: "Adjust crop",
    CHANGE_Z_INDEX: "Reorder layer",
    SHOW_LAYER: "Show layer",
    HIDE_LAYER: "Hide layer",
    LOCK_LAYER: "Lock layer",
    UNLOCK_LAYER: "Unlock layer",
    RESET_LAYER: "Reset layer",
    RESTORE_LAYER: "Restore layer",
    RESTORE_DOCUMENT: "Restore saved version",
  };
  return names[operation.type];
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

export function CreativeEditorShell({
  payload,
  eligibility,
  launchContext,
}: {
  payload: ReadonlyCreativeEditorPayload;
  eligibility: CreativeEditorEligibility;
  launchContext?: CreativeEditorLaunchContext;
}) {
  const canvasRef = useRef<CreativeCanvasHandle>(null);
  const documentRef = useRef(payload.document);
  const revisionRef = useRef(payload.document.revision);
  const pendingBatchesRef = useRef<CreativeEditBatch[]>([]);
  const saveInFlightRef = useRef(false);
  const [workingDocument, setWorkingDocument] = useState(payload.document);
  const [assetPreviews, setAssetPreviews] = useState(payload.assetPreviews);
  const [assetOptions, setAssetOptions] = useState(payload.assetOptions);
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null);
  const [editingLayerId, setEditingLayerId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [mobileTab, setMobileTab] = useState<MobileEditorTab | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saveState, setSaveState] = useState<EditorSaveState>("SAVED");
  const [pendingBatches, setPendingBatches] = useState<CreativeEditBatch[]>([]);
  const [history, setHistory] = useState<CreativeEditorHistory>(() =>
    rebuildCreativeEditorHistory(payload.operationHistory),
  );
  const [recovery, setRecovery] = useState<CreativeEditorRecovery | null>(null);
  const [versionDirty, setVersionDirty] = useState(false);
  const [saveBusy, setSaveBusy] = useState(false);
  const [savedResetDocument, setSavedResetDocument] = useState(
    payload.resetDocuments.saved,
  );
  const [versionHistory, setVersionHistory] = useState(payload.versionHistory);
  const [busyVersionId, setBusyVersionId] = useState<string | null>(null);
  const [chatBusy, setChatBusy] = useState(false);
  const [savedVersion, setSavedVersion] = useState<{
    id: string;
    versionNumber: number;
    previewUrl: string | null;
  } | null>(null);
  const trackEditorEvent = useCallback(
    (
      eventType:
        | "creative_editor_opened"
        | "creative_editor_closed"
        | "creative_layer_selected"
        | "creative_save_started"
        | "creative_version_saved"
        | "creative_render_failed"
        | "creative_version_selected_for_post",
      metadata: Record<string, string | number> = {},
    ) => {
      void fetch("/api/creative-editor/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventType,
          workspaceId: payload.workspaceId,
          projectId: payload.project.id,
          documentId: documentRef.current.id,
          creativeVersionId: payload.project.versionId,
          metadata: {
            templateId: documentRef.current.template.id,
            ...metadata,
          },
        }),
      }).catch(() => undefined);
    },
    [payload.project.id, payload.project.versionId, payload.workspaceId],
  );
  const directManipulation =
    eligibility.capabilities.moveLayers ||
    eligibility.capabilities.editText ||
    eligibility.capabilities.replaceImages ||
    eligibility.capabilities.cropImages;
  const selectedLayer = useMemo(
    () =>
      workingDocument.layers.find((layer) => layer.id === selectedLayerId) ??
      null,
    [workingDocument.layers, selectedLayerId],
  );
  useEffect(() => {
    trackEditorEvent("creative_editor_opened");
    return () => trackEditorEvent("creative_editor_closed");
  }, [trackEditorEvent]);
  useEffect(() => {
    if (selectedLayer)
      trackEditorEvent("creative_layer_selected", {
        layerRole: selectedLayer.semanticRole,
      });
  }, [selectedLayer, trackEditorEvent]);
  const selectLayer = useCallback((layerId: string) => {
    setSelectedLayerId(layerId);
    canvasRef.current?.selectLayer(layerId);
  }, []);
  const onCanvasSelection = useCallback((layerId: string | null) => {
    setSelectedLayerId(layerId);
  }, []);
  const onZoomChange = useCallback((value: number) => setZoom(value), []);
  const requestTextEdit = useCallback((layerId: string) => {
    setSelectedLayerId(layerId);
    setEditingLayerId(layerId);
  }, []);

  const replacePendingBatches = useCallback(
    (
      next:
        | CreativeEditBatch[]
        | ((current: CreativeEditBatch[]) => CreativeEditBatch[]),
    ) => {
      setPendingBatches((current) => {
        const resolved = typeof next === "function" ? next(current) : next;
        pendingBatchesRef.current = resolved;
        return resolved;
      });
    },
    [],
  );

  const commitBatch = useCallback(
    (
      nextDocument: EditableCreativeDocumentV1,
      batch: CreativeEditBatch,
      nextHistory?: CreativeEditorHistory,
    ) => {
      documentRef.current = nextDocument;
      setWorkingDocument(nextDocument);
      setDirty(true);
      setVersionDirty(true);
      setError(null);
      if (nextHistory) setHistory(nextHistory);
      else setHistory((current) => recordCreativeEditBatch(current, batch));
      if (payload.autosave) {
        replacePendingBatches((current) => [...current, batch]);
        setSaveState(
          typeof navigator !== "undefined" && !navigator.onLine
            ? "OFFLINE"
            : "DIRTY",
        );
      }
    },
    [payload.autosave, replacePendingBatches],
  );

  const applyOperation = useCallback(
    (
      operation: CreativeEditOperation,
      context: CreativeEditContext = {},
      batchSource: "DIRECT" | "RESET_LAYER" | "RESET_DOCUMENT" = "DIRECT",
    ) => {
      try {
        const before = documentRef.current;
        const next = applyCreativeEditOperation(before, operation, context);
        const batch = createCreativeEditBatch({
          id: operationId(),
          source: batchSource,
          summary: operationSummary(operation),
          operations: [operation],
          before,
          after: next,
          createdAt: new Date().toISOString(),
          idFactory: operationId,
        });
        commitBatch(next, batch);
        return true;
      } catch (operationError) {
        setError(
          operationError instanceof CreativeEditError
            ? operationError.message
            : "That change could not be applied.",
        );
        return false;
      }
    },
    [commitBatch],
  );

  const directTransform = useCallback(
    (transform: DirectCanvasTransform) => {
      const layer = documentRef.current.layers.find(
        (candidate) => candidate.id === transform.layerId,
      );
      if (!layer) return false;
      if (transform.kind === "MOVE")
        return applyOperation({
          type: "MOVE_LAYER",
          layerId: layer.id,
          previousValue: {
            x: layer.geometry.x,
            y: layer.geometry.y,
          },
          requestedValue: {
            x: transform.bounds.x,
            y: transform.bounds.y,
          },
          source: transform.source,
          clientOperationId: operationId(),
        });
      if (transform.kind === "RESIZE")
        return applyOperation({
          type: "RESIZE_LAYER",
          layerId: layer.id,
          previousValue: {
            x: layer.geometry.x,
            y: layer.geometry.y,
            width: layer.geometry.width,
            height: layer.geometry.height,
          },
          requestedValue: transform.bounds,
          source: transform.source,
          clientOperationId: operationId(),
        });
      return applyOperation({
        type: "ROTATE_LAYER",
        layerId: layer.id,
        previousValue: layer.geometry.rotation,
        requestedValue: transform.rotation,
        source: transform.source,
        clientOperationId: operationId(),
      });
    },
    [applyOperation],
  );

  function activeLayer() {
    return documentRef.current.layers.find(
      (candidate) => candidate.id === selectedLayerId,
    );
  }

  function move(position: { x: number; y: number }) {
    const layer = activeLayer();
    if (!layer) return;
    applyOperation({
      type: "MOVE_LAYER",
      layerId: layer.id,
      previousValue: { x: layer.geometry.x, y: layer.geometry.y },
      requestedValue: position,
      source: "DIRECT_CONTROL",
      clientOperationId: operationId(),
    });
  }

  function resize(bounds: {
    x: number;
    y: number;
    width: number;
    height: number;
  }) {
    const layer = activeLayer();
    if (!layer) return;
    applyOperation({
      type: "RESIZE_LAYER",
      layerId: layer.id,
      previousValue: {
        x: layer.geometry.x,
        y: layer.geometry.y,
        width: layer.geometry.width,
        height: layer.geometry.height,
      },
      requestedValue: bounds,
      source: "DIRECT_CONTROL",
      clientOperationId: operationId(),
    });
  }

  function rotate(rotation: number) {
    const layer = activeLayer();
    if (!layer) return;
    applyOperation({
      type: "ROTATE_LAYER",
      layerId: layer.id,
      previousValue: layer.geometry.rotation,
      requestedValue: rotation,
      source: "DIRECT_CONTROL",
      clientOperationId: operationId(),
    });
  }

  async function requestTextFit(
    layer: Extract<EditableCreativeLayerV1, { type: "TEXT" }>,
    value: string,
    fontToken?: string,
  ) {
    const response = await fetch("/api/creative-editor/text-fit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: payload.project.id,
        creativeVersionId: payload.project.versionId,
        layerId: layer.id,
        value,
        ...(fontToken ? { fontToken } : {}),
      }),
    });
    const result = (await response.json()) as {
      fit?: TextFitResult;
      message?: string;
      error?: string;
    };
    if (!response.ok || !result.fit) {
      setError(
        result.message ??
          (layer.semanticRole === "HEADLINE"
            ? "This headline is too long for this layout."
            : "Shorten the text or choose another design."),
      );
      return null;
    }
    return result.fit;
  }

  async function updateText(value: string) {
    const layer = activeLayer();
    if (layer?.type !== "TEXT") return false;
    const fit = await requestTextFit(layer, value);
    if (!fit) return false;
    const applied = applyOperation(
      {
        type: "UPDATE_TEXT",
        layerId: layer.id,
        previousValue: layer.text.value,
        requestedValue: value,
        source: "DIRECT_CONTROL",
        clientOperationId: operationId(),
      },
      { textFit: fit },
    );
    if (applied) setEditingLayerId(null);
    return applied;
  }

  async function updateFont(fontToken: string) {
    const layer = activeLayer();
    if (layer?.type !== "TEXT") return false;
    const fit = await requestTextFit(layer, layer.text.value, fontToken);
    if (!fit) return false;
    return applyOperation(
      {
        type: "CHANGE_FONT",
        layerId: layer.id,
        previousValue: layer.text.fontToken,
        requestedValue: fontToken,
        source: "DIRECT_CONTROL",
        clientOperationId: operationId(),
      },
      { textFit: fit },
    );
  }

  function updateColour(
    target: "TEXT" | "BACKGROUND" | "FILL" | "STROKE",
    token: string,
  ) {
    const layer = activeLayer();
    if (!layer) return;
    const previous =
      layer.type === "TEXT"
        ? target === "BACKGROUND"
          ? (layer.text.backgroundColourToken ?? null)
          : layer.text.colourToken
        : layer.type === "SHAPE"
          ? target === "STROKE"
            ? (layer.shape.strokeColourToken ?? null)
            : (layer.shape.fillColourToken ?? null)
          : null;
    applyOperation({
      type: "CHANGE_COLOUR",
      layerId: layer.id,
      target,
      previousValue: previous,
      requestedValue: token,
      source: "DIRECT_CONTROL",
      clientOperationId: operationId(),
    });
  }

  function replaceImage(asset: EditorAssetOption) {
    const layer = activeLayer();
    if (layer?.type !== "IMAGE") return;
    applyOperation(
      {
        type: "REPLACE_IMAGE",
        layerId: layer.id,
        previousValue: layer.image.assetId,
        requestedValue: asset.id,
        source: "DIRECT_CONTROL",
        clientOperationId: operationId(),
      },
      {
        eligibleAssets: [
          asset,
          ...assetOptions.filter((candidate) => candidate.id !== asset.id),
        ].map((candidate) => ({
          id: candidate.id,
          workspaceId: payload.workspaceId,
          brandId: workingDocument.brandId,
          approvalStatus: "APPROVED",
          eligibilityStatus: "READY_TO_USE",
          doNotUse: false,
        })),
      },
    );
  }

  function updateCrop(crop: {
    x: number;
    y: number;
    width: number;
    height: number;
  }) {
    const layer = activeLayer();
    if (layer?.type !== "IMAGE") return;
    applyOperation({
      type: "SET_CROP",
      layerId: layer.id,
      previousValue: layer.image.crop,
      requestedValue: crop,
      source: "DIRECT_CONTROL",
      clientOperationId: operationId(),
    });
  }

  function updateVisibility(visible: boolean) {
    const layer = activeLayer();
    if (!layer) return;
    applyOperation(
      visible
        ? {
            type: "SHOW_LAYER",
            layerId: layer.id,
            previousValue: false,
            requestedValue: true,
            source: "DIRECT_CONTROL",
            clientOperationId: operationId(),
          }
        : {
            type: "HIDE_LAYER",
            layerId: layer.id,
            previousValue: true,
            requestedValue: false,
            source: "DIRECT_CONTROL",
            clientOperationId: operationId(),
          },
    );
  }

  function updateLock(locked: boolean) {
    const layer = activeLayer();
    if (!layer) return;
    applyOperation(
      locked
        ? {
            type: "LOCK_LAYER",
            layerId: layer.id,
            previousValue: false,
            requestedValue: true,
            source: "DIRECT_CONTROL",
            clientOperationId: operationId(),
          }
        : {
            type: "UNLOCK_LAYER",
            layerId: layer.id,
            previousValue: true,
            requestedValue: false,
            source: "DIRECT_CONTROL",
            clientOperationId: operationId(),
          },
    );
  }

  function updateOrder(direction: "UP" | "DOWN") {
    const layer = activeLayer();
    if (!layer) return;
    const ordered = [...documentRef.current.layers].sort(
      (left, right) => left.zIndex - right.zIndex,
    );
    const index = ordered.findIndex((candidate) => candidate.id === layer.id);
    const target = ordered[index + (direction === "UP" ? 1 : -1)];
    if (!target) return;
    applyOperation({
      type: "CHANGE_Z_INDEX",
      layerId: layer.id,
      previousValue: layer.zIndex,
      requestedValue: target.zIndex,
      source: "DIRECT_CONTROL",
      clientOperationId: operationId(),
    });
  }

  function resetLayer(source: "GENERATED_DOCUMENT" | "SAVED_VERSION") {
    const layer = activeLayer();
    if (!layer) return;
    const resetDocument =
      source === "GENERATED_DOCUMENT"
        ? payload.resetDocuments.generated
        : savedResetDocument;
    applyOperation(
      {
        type: "RESET_LAYER",
        layerId: layer.id,
        previousValue: layer,
        requestedValue: source,
        source: "DIRECT_CONTROL",
        clientOperationId: operationId(),
      },
      { resetDocument },
      "RESET_LAYER",
    );
  }

  function resetDesign(source: "GENERATED_DOCUMENT" | "SAVED_VERSION") {
    if (
      dirty &&
      !window.confirm(
        `Reset the entire design to the ${
          source === "GENERATED_DOCUMENT" ? "generated design" : "saved version"
        }? You can undo this change.`,
      )
    )
      return;
    const resetDocument =
      source === "GENERATED_DOCUMENT"
        ? payload.resetDocuments.generated
        : savedResetDocument;
    const before = documentRef.current;
    const operations: CreativeEditOperation[] = before.layers.flatMap(
      (layer) => {
        const original = resetDocument.layers.find(
          (candidate) => candidate.id === layer.id,
        );
        return original && JSON.stringify(original) !== JSON.stringify(layer)
          ? [
              {
                type: "RESET_LAYER" as const,
                layerId: layer.id,
                previousValue: layer,
                requestedValue: source,
                source: "DIRECT_CONTROL" as const,
                clientOperationId: operationId(),
              },
            ]
          : [];
      },
    );
    if (!operations.length) {
      setError("The design already matches that source.");
      return;
    }
    try {
      const next = operations.reduce(
        (document, operation) =>
          applyCreativeEditOperation(document, operation, { resetDocument }),
        before,
      );
      const batch = createCreativeEditBatch({
        id: operationId(),
        source: "RESET_DOCUMENT",
        summary:
          source === "GENERATED_DOCUMENT"
            ? "Reset design to generated"
            : "Reset design to saved version",
        operations,
        before,
        after: next,
        createdAt: new Date().toISOString(),
        idFactory: operationId,
      });
      commitBatch(next, batch);
    } catch {
      setError("The design could not be reset.");
    }
  }

  function addUploadedAsset(asset: EditorAssetOption) {
    setAssetOptions((current) => [
      asset,
      ...current.filter((candidate) => candidate.id !== asset.id),
    ]);
    setAssetPreviews((current) => ({
      ...current,
      [asset.id]: {
        url: asset.url,
        width: asset.width,
        height: asset.height,
      },
    }));
  }

  function undo() {
    const result = nextUndoBatch(history, {
      id: operationId(),
      createdAt: new Date().toISOString(),
    });
    if (!result) return;
    try {
      const next = applyHistoryOperations(
        documentRef.current,
        result.batch.operations,
      );
      commitBatch(next, result.batch, result.history);
    } catch {
      setError(
        "This change can no longer be undone safely. Reload the latest draft.",
      );
    }
  }

  function redo() {
    const result = nextRedoBatch(history, {
      id: operationId(),
      createdAt: new Date().toISOString(),
    });
    if (!result) return;
    try {
      const next = applyHistoryOperations(
        documentRef.current,
        result.batch.operations,
      );
      commitBatch(next, result.batch, result.history);
    } catch {
      setError(
        "This change can no longer be redone safely. Reload the latest draft.",
      );
    }
  }

  const savePendingChanges = useCallback(async () => {
    if (
      !payload.autosave ||
      saveInFlightRef.current ||
      !pendingBatchesRef.current.length
    )
      return;
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setSaveState("OFFLINE");
      return;
    }
    const batches = pendingBatchesRef.current.slice(0, 25);
    const batchIds = new Set(batches.map((batch) => batch.id));
    const document = documentRef.current;
    const expectedRevision = revisionRef.current;
    saveInFlightRef.current = true;
    setSaveState("SAVING");
    try {
      const response = await fetch("/api/creative-editor/autosave", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: payload.project.id,
          documentId: document.id,
          expectedRevision,
          document,
          batches,
        }),
      });
      const result = (await response.json()) as {
        document?: EditableCreativeDocumentV1;
        revision?: number;
        error?: string;
        message?: string;
      };
      if (response.status === 409) {
        setSaveState("CONFLICT");
        setError(
          result.message ??
            "Conflict detected. Reload the latest draft before saving.",
        );
        return;
      }
      if (!response.ok || !result.document || result.revision === undefined)
        throw new Error(result.message ?? "Save failed.");
      const savedDocument = editableCreativeDocumentSchema.parse(
        result.document,
      );
      revisionRef.current = result.revision;
      const rebased = editableCreativeDocumentSchema.parse({
        ...documentRef.current,
        revision: result.revision,
        updatedBy: savedDocument.updatedBy,
        updatedAt: savedDocument.updatedAt,
      });
      documentRef.current = rebased;
      setWorkingDocument(rebased);
      replacePendingBatches((current) => {
        const remaining = current.filter((batch) => !batchIds.has(batch.id));
        setDirty(remaining.length > 0);
        setSaveState(remaining.length ? "DIRTY" : "SAVED");
        if (!remaining.length)
          localStorage.removeItem(creativeEditorRecoveryKey(document.id));
        return remaining;
      });
      setError(null);
    } catch (saveError) {
      const offline = typeof navigator !== "undefined" && !navigator.onLine;
      setSaveState(offline ? "OFFLINE" : "FAILED");
      setError(
        offline
          ? "You are offline. Changes will save when the connection returns."
          : saveError instanceof Error
            ? saveError.message
            : "Save failed. Your changes are still available locally.",
      );
    } finally {
      saveInFlightRef.current = false;
    }
  }, [payload.autosave, payload.project.id, replacePendingBatches]);

  useEffect(() => {
    if (
      !payload.autosave ||
      !pendingBatches.length ||
      saveState === "SAVING" ||
      saveState === "CONFLICT" ||
      saveState === "OFFLINE"
    )
      return;
    return scheduleCreativeEditorAutosave(() => {
      void savePendingChanges();
    });
  }, [
    payload.autosave,
    pendingBatches,
    savePendingChanges,
    saveState,
    workingDocument,
  ]);

  useEffect(() => {
    if (!payload.autosave) return;
    const key = creativeEditorRecoveryKey(payload.document.id);
    if (!pendingBatches.length) return;
    localStorage.setItem(
      key,
      serializeCreativeEditorRecovery({
        document: workingDocument,
        expectedRevision: revisionRef.current,
        batches: pendingBatches,
        savedAt: new Date().toISOString(),
      }),
    );
  }, [payload.autosave, payload.document.id, pendingBatches, workingDocument]);

  useEffect(() => {
    if (!payload.autosave) return;
    const found = parseCreativeEditorRecovery(
      localStorage.getItem(creativeEditorRecoveryKey(payload.document.id)),
    );
    if (
      found &&
      found.document.id === payload.document.id &&
      found.expectedRevision === payload.document.revision
    ) {
      const timer = window.setTimeout(() => setRecovery(found), 0);
      return () => window.clearTimeout(timer);
    }
  }, [payload.autosave, payload.document.id, payload.document.revision]);

  useEffect(() => {
    if (!payload.autosave) return;
    const onOnline = () => {
      if (pendingBatchesRef.current.length) {
        setSaveState("DIRTY");
        void savePendingChanges();
      }
    };
    const onOffline = () => {
      if (pendingBatchesRef.current.length) setSaveState("OFFLINE");
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [payload.autosave, savePendingChanges]);

  useEffect(() => {
    if (!payload.autosave) return;
    const warn = (event: BeforeUnloadEvent) => {
      if (!pendingBatchesRef.current.length && !saveInFlightRef.current) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [payload.autosave]);

  function recoverLocalChanges() {
    if (!recovery) return;
    const restored = editableCreativeDocumentSchema.parse(recovery.document);
    documentRef.current = restored;
    revisionRef.current = recovery.expectedRevision;
    setWorkingDocument(restored);
    replacePendingBatches(recovery.batches);
    setHistory(
      rebuildCreativeEditorHistory([
        ...payload.operationHistory,
        ...recovery.batches,
      ]),
    );
    setDirty(true);
    setSaveState(navigator.onLine ? "DIRTY" : "OFFLINE");
    setRecovery(null);
  }

  function discardLocalRecovery() {
    localStorage.removeItem(creativeEditorRecoveryKey(payload.document.id));
    setRecovery(null);
  }

  async function saveChanges() {
    if (
      !payload.saveEnabled ||
      !versionDirty ||
      pendingBatchesRef.current.length ||
      saveInFlightRef.current
    )
      return;
    setSaveBusy(true);
    setError(null);
    trackEditorEvent("creative_save_started");
    try {
      const response = await fetch("/api/creative-editor/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: payload.project.id,
          documentId: documentRef.current.id,
          expectedRevision: revisionRef.current,
        }),
      });
      const result = (await response.json()) as {
        creativeVersionId?: string;
        versionNumber?: number;
        previewUrl?: string | null;
        workingDocument?: EditableCreativeDocumentV1;
        message?: string;
      };
      if (
        !response.ok ||
        !result.creativeVersionId ||
        result.versionNumber === undefined
      )
        throw new Error(
          result.message ??
            (response.status === 202
              ? "This design is already being saved."
              : "The final design could not be rendered."),
        );
      if (result.workingDocument) {
        const next = editableCreativeDocumentSchema.parse(
          result.workingDocument,
        );
        documentRef.current = next;
        revisionRef.current = next.revision;
        setWorkingDocument(next);
        setSavedResetDocument(next);
      }
      setVersionDirty(false);
      setSavedVersion({
        id: result.creativeVersionId,
        versionNumber: result.versionNumber,
        previewUrl: result.previewUrl ?? null,
      });
      trackEditorEvent("creative_version_saved", { qaStatus: "PASSED" });
      setVersionHistory((current) => [
        {
          id: result.creativeVersionId!,
          versionNumber: result.versionNumber!,
          createdAt: new Date().toISOString(),
          actorLabel: "You",
          summary: "Saved editor changes",
          source: "Editor",
          qaStatus: "PASSED",
          thumbnailUrl: result.previewUrl ?? null,
          current: false,
        },
        ...current.filter((version) => version.id !== result.creativeVersionId),
      ]);
    } catch (saveError) {
      trackEditorEvent("creative_render_failed", {
        failureCode: saveError instanceof Error ? saveError.name : "UNKNOWN",
      });
      setError(
        saveError instanceof Error
          ? saveError.message
          : "The final design could not be rendered.",
      );
    } finally {
      setSaveBusy(false);
    }
  }

  async function selectSavedVersion(versionId: string) {
    const confirmApprovalInvalidation = launchContext?.postId
      ? window.confirm(
          "Use this new version for the post? If it was approved, approval will be cleared but its schedule will stay in place.",
        )
      : false;
    if (launchContext?.postId && !confirmApprovalInvalidation) return;
    setBusyVersionId(versionId);
    setError(null);
    try {
      const response = await fetch("/api/creative-editor/versions/select", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: payload.project.id,
          versionId,
          action: launchContext?.postId ? "REPLACE_POST" : "MAKE_CURRENT",
          postId: launchContext?.postId,
          confirmApprovalInvalidation,
        }),
      });
      const result = (await response.json()) as { message?: string };
      if (!response.ok)
        throw new Error(
          result.message ?? "This version could not be selected.",
        );
      setVersionHistory((current) =>
        current.map((version) => ({
          ...version,
          current: version.id === versionId,
        })),
      );
      setSavedVersion((current) =>
        current?.id === versionId ? null : current,
      );
      if (launchContext?.postId)
        trackEditorEvent("creative_version_selected_for_post");
    } catch (versionError) {
      setError(
        versionError instanceof Error
          ? versionError.message
          : "This version could not be selected.",
      );
    } finally {
      setBusyVersionId(null);
    }
  }

  async function restoreVersion(versionId: string) {
    setBusyVersionId(versionId);
    setError(null);
    try {
      const response = await fetch(
        `/api/creative-editor/versions/${versionId}/document`,
      );
      const result = (await response.json()) as {
        document?: EditableCreativeDocumentV1;
        assetPreviews?: typeof assetPreviews;
        error?: string;
      };
      if (!response.ok || !result.document)
        throw new Error("This saved version could not be restored.");
      const source = editableCreativeDocumentSchema.parse(result.document);
      const current = documentRef.current;
      const applied = applyOperation(
        {
          type: "RESTORE_DOCUMENT",
          layerId: current.id,
          previousValue: visualDocument(current),
          requestedValue: visualDocument(source),
          source: "SYSTEM",
          clientOperationId: operationId(),
        },
        {},
        "RESET_DOCUMENT",
      );
      if (!applied) return;
      setAssetPreviews((previews) => ({
        ...previews,
        ...(result.assetPreviews ?? {}),
      }));
      setSavedVersion(null);
    } catch (versionError) {
      setError(
        versionError instanceof Error
          ? versionError.message
          : "This saved version could not be restored.",
      );
    } finally {
      setBusyVersionId(null);
    }
  }

  async function applyChatInstruction(
    instruction: string,
    conversation: Array<{ role: "USER" | "ASSISTANT"; content: string }>,
    confirmed: boolean,
  ): Promise<EditorChatResponse> {
    if (
      !payload.aiChatEnabled ||
      pendingBatchesRef.current.length ||
      saveInFlightRef.current
    )
      throw new Error("Wait for the current changes to finish saving.");
    setChatBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/creative-editor/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: payload.project.id,
          documentId: documentRef.current.id,
          expectedRevision: revisionRef.current,
          instruction,
          selectedLayerId,
          conversation,
          confirmed,
        }),
      });
      const result = (await response.json()) as {
        plan?: {
          intent: string;
          operations: CreativeEditOperation[];
          requiresConfirmation: boolean;
          estimatedCredits: number;
          clarificationQuestion?: string;
          responseMessage: string;
          warnings: string[];
        };
        contexts?: CreativeEditContext[];
        localAction?: "UNDO" | "REDO";
        message?: string;
      };
      if (!response.ok || !result.plan)
        throw new Error(
          result.message ?? "BrandForge could not safely apply that change.",
        );
      if (result.localAction === "UNDO") undo();
      if (result.localAction === "REDO") redo();
      if (result.plan.operations.length) {
        const before = documentRef.current;
        const next = applyCreativeEditBatch({
          document: before,
          operations: result.plan.operations,
          contexts: result.contexts,
        });
        const batch = createCreativeEditBatch({
          id: operationId(),
          summary: `BrandForge: ${result.plan.responseMessage}`,
          operations: result.plan.operations,
          before,
          after: next,
          createdAt: new Date().toISOString(),
          idFactory: operationId,
        });
        commitBatch(next, batch);
      }
      return {
        plan: result.plan,
        applied:
          result.plan.operations.length > 0 || Boolean(result.localAction),
      };
    } finally {
      setChatBusy(false);
    }
  }

  async function estimateLocalizedEdit(input: {
    instruction: string;
    mask: File;
  }) {
    if (!selectedLayer || selectedLayer.type !== "IMAGE") return;
    const form = new FormData();
    form.set("projectId", payload.project.id);
    form.set("documentId", documentRef.current.id);
    form.set("expectedRevision", String(revisionRef.current));
    form.set("layerId", selectedLayer.id);
    form.set("sourceAssetId", selectedLayer.image.assetId);
    form.set("instruction", input.instruction);
    form.set("modelAlias", "localized-openai-gpt-image-1");
    form.set("highFidelity", "true");
    form.set("mask", input.mask);
    const response = await fetch(
      "/api/creative-editor/localized-edit/estimate",
      {
        method: "POST",
        body: form,
      },
    );
    const result = (await response.json()) as { message?: string };
    if (!response.ok)
      throw new Error(result.message ?? "The selected edit area is not valid.");
    setError(
      result.message ??
        "Localized image editing is currently in benchmark validation.",
    );
  }

  const editorInfoPanel = (
    <div className="space-y-4">
      <EditorSidebar
        key={`${selectedLayer?.id ?? "none"}:${selectedLayer?.type === "TEXT" ? selectedLayer.text.value : ""}`}
        document={workingDocument}
        layer={selectedLayer}
        directManipulation={directManipulation}
        editingLayerId={editingLayerId}
        assets={assetOptions}
        projectId={payload.project.id}
        onMove={move}
        onResize={resize}
        onRotate={rotate}
        onText={updateText}
        onFont={updateFont}
        onColour={updateColour}
        onReplaceImage={replaceImage}
        onCrop={updateCrop}
        onVisibility={updateVisibility}
        onLock={updateLock}
        onOrder={updateOrder}
        onResetLayer={resetLayer}
        onResetDesign={resetDesign}
        onAssetUploaded={addUploadedAsset}
      />
      {payload.localizedImageEditEnabled &&
      selectedLayer?.type === "IMAGE" &&
      assetPreviews[selectedLayer.image.assetId] ? (
        <LocalizedMaskEditor
          source={assetPreviews[selectedLayer.image.assetId]!}
          enabled={saveState === "SAVED" && pendingBatches.length === 0}
          onSubmit={estimateLocalizedEdit}
        />
      ) : null}
      {payload.versionHistoryEnabled ? (
        <EditorVersionHistory
          versions={versionHistory}
          busyVersionId={busyVersionId}
          onUse={(versionId) => void selectSavedVersion(versionId)}
          onRestore={(versionId) => void restoreVersion(versionId)}
        />
      ) : null}
    </div>
  );
  const chatPanel = (
    <EditorChatPanel
      enabled={
        payload.aiChatEnabled &&
        saveState === "SAVED" &&
        pendingBatches.length === 0
      }
      statusText={
        !payload.aiChatEnabled
          ? "AI editing is off"
          : saveState !== "SAVED" || pendingBatches.length
            ? "Waiting for the draft to save"
            : "Describe a precise design change"
      }
      busy={chatBusy}
      onInstruction={applyChatInstruction}
      onUndo={undo}
    />
  );
  const sidebar = (
    <div className="space-y-4">
      {editorInfoPanel}
      {chatPanel}
    </div>
  );

  return (
    <div className="-m-4 flex min-h-[calc(100dvh-5rem)] flex-col overflow-hidden rounded-2xl border border-[#d8d5cd] bg-white sm:-m-5 lg:-m-6 lg:h-[calc(100dvh-3rem)] lg:min-h-0">
      <EditorToolbar
        projectId={payload.project.id}
        title={payload.project.title}
        versionNumber={payload.project.versionNumber}
        zoom={zoom}
        directManipulation={directManipulation}
        dirty={dirty}
        autosave={payload.autosave}
        saveState={saveState}
        canUndo={history.cursor > 0}
        canRedo={history.cursor < history.entries.length}
        onUndo={undo}
        onRedo={redo}
        saveEnabled={payload.saveEnabled}
        canSave={
          versionDirty && saveState === "SAVED" && pendingBatches.length === 0
        }
        saveBusy={saveBusy}
        onSave={() => void saveChanges()}
        onZoomOut={() => canvasRef.current?.zoomOut()}
        onZoomIn={() => canvasRef.current?.zoomIn()}
        onFit={() => canvasRef.current?.fit()}
        onReset={() => canvasRef.current?.reset()}
      />
      <div className="grid min-h-0 flex-1 lg:grid-cols-[220px_minmax(0,1fr)_350px]">
        <aside className="hidden overflow-y-auto border-r border-[#dedbd3] bg-white p-3 lg:block">
          <LayerPanel
            layers={workingDocument.layers}
            selectedLayerId={selectedLayerId}
            onSelect={selectLayer}
          />
          {launchContext ? (
            <div className="flex items-center justify-between border-b border-[#dedbd3] bg-[#fcfbf8] px-4 py-2 text-xs text-[#625f58]">
              <span>
                Editing from{" "}
                {launchContext.source.replaceAll("_", " ").toLowerCase()}.
                {launchContext.postId
                  ? " The post remains on its current version until you explicitly use a saved version."
                  : ""}
              </span>
              <button
                type="button"
                className="font-semibold text-[#35322c]"
                onClick={() => window.location.assign(launchContext.returnPath)}
              >
                Return
              </button>
            </div>
          ) : null}
        </aside>
        <main
          className="relative min-h-0 overflow-hidden"
          aria-label="Editor canvas workspace"
        >
          <CreativeCanvas
            ref={canvasRef}
            document={workingDocument}
            assetPreviews={assetPreviews}
            selectedLayerId={selectedLayerId}
            directManipulation={directManipulation}
            onDirectTransform={directTransform}
            onRequestTextEdit={requestTextEdit}
            onSelectedLayerChange={onCanvasSelection}
            onZoomChange={onZoomChange}
          />
          <div className="pointer-events-none absolute left-3 top-3 rounded-full border border-white/70 bg-white/90 px-3 py-1.5 text-[11px] font-semibold text-[#65625b] shadow-sm">
            {directManipulation ? "Direct editing" : "Structured preview"}
          </div>
          {recovery ? (
            <div
              role="alert"
              className="absolute left-1/2 top-4 z-30 w-[min(92%,520px)] -translate-x-1/2 rounded-xl border border-[#e2b974] bg-[#fff8e7] p-4 text-sm text-[#654817] shadow-xl"
            >
              <p className="font-semibold">Unsaved local changes were found.</p>
              <p className="mt-1 text-xs">
                Recover them only if this is the device where you last edited.
              </p>
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  className="rounded-lg bg-[#654817] px-3 py-2 text-xs font-semibold text-white"
                  onClick={recoverLocalChanges}
                >
                  Recover changes
                </button>
                <button
                  type="button"
                  className="rounded-lg px-3 py-2 text-xs font-semibold"
                  onClick={discardLocalRecovery}
                >
                  Discard recovery
                </button>
              </div>
            </div>
          ) : null}
          {savedVersion ? (
            <div
              role="status"
              className="absolute bottom-4 left-1/2 z-20 flex w-[min(92%,560px)] -translate-x-1/2 items-center gap-3 rounded-xl border border-[#b9d9be] bg-[#f1faf2] p-3 text-sm text-[#245e31] shadow-xl"
            >
              {savedVersion.previewUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={savedVersion.previewUrl}
                  alt=""
                  className="size-14 rounded-lg object-cover"
                />
              ) : null}
              <div className="min-w-0 flex-1">
                <p className="font-semibold">
                  Version {savedVersion.versionNumber} is ready
                </p>
                <p className="text-xs">
                  {launchContext?.postId
                    ? `Scheduled post still uses Version ${payload.project.versionNumber}. Select Use this version to update the draft.`
                    : "Your original remains unchanged until you choose this version."}
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                disabled={busyVersionId === savedVersion.id}
                onClick={() => void selectSavedVersion(savedVersion.id)}
              >
                Use this version
              </Button>
              <button
                type="button"
                className="min-h-10 px-2 text-xs font-semibold"
                onClick={() => setSavedVersion(null)}
              >
                Dismiss
              </button>
            </div>
          ) : null}
          {error ? (
            <div
              role="alert"
              className="absolute bottom-4 left-1/2 z-30 max-w-[min(90%,480px)] -translate-x-1/2 rounded-xl bg-[#8d321f] px-4 py-3 text-sm font-medium text-white shadow-xl"
            >
              <p>{error}</p>
              {saveState === "CONFLICT" ? (
                <div className="mt-3 flex items-center gap-2">
                  <button
                    type="button"
                    className="rounded-lg bg-white px-3 py-2 text-xs font-bold text-[#8d321f]"
                    onClick={() => window.location.reload()}
                  >
                    Reload latest
                  </button>
                  <span className="text-xs font-normal">
                    Your local operations remain on this device. Saving as a
                    separate version arrives in E5.
                  </span>
                </div>
              ) : saveState === "FAILED" ? (
                <button
                  type="button"
                  className="mt-3 rounded-lg bg-white px-3 py-2 text-xs font-bold text-[#8d321f]"
                  onClick={() => void savePendingChanges()}
                >
                  Try saving again
                </button>
              ) : null}
            </div>
          ) : null}
        </main>
        <aside className="hidden overflow-y-auto border-l border-[#dedbd3] bg-white p-4 lg:block">
          {sidebar}
        </aside>
      </div>
      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {error ??
          (selectedLayer
            ? `${selectedLayer.name} selected. ${selectedLayer.semanticRole.replaceAll("_", " ")} layer.`
            : "No layer selected.")}
      </p>

      <MobileEditorTabs active={mobileTab} onChange={setMobileTab} />
      {mobileTab ? (
        <section
          role="dialog"
          aria-modal="true"
          aria-label={`${mobileTab.toLowerCase()} panel`}
          className="fixed inset-x-3 bottom-[4.8rem] z-30 max-h-[58dvh] overflow-y-auto rounded-2xl border border-[#dedbd3] bg-white p-4 shadow-[0_18px_60px_rgba(24,24,22,.2)] lg:hidden"
        >
          <button
            type="button"
            onClick={() => setMobileTab(null)}
            className="absolute right-3 top-3 grid size-11 place-items-center rounded-full text-[#625f58] hover:bg-[#f3f1ec] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff5c35]"
            aria-label="Close panel"
          >
            <X size={18} />
          </button>
          {mobileTab === "LAYERS" ? (
            <LayerPanel
              layers={workingDocument.layers}
              selectedLayerId={selectedLayerId}
              onSelect={selectLayer}
            />
          ) : mobileTab === "ASK" ? (
            chatPanel
          ) : (
            editorInfoPanel
          )}
        </section>
      ) : null}
    </div>
  );
}
