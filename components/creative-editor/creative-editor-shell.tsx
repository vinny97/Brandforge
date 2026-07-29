"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { X } from "lucide-react";

import type { EditableCreativeLayerV1 } from "@/lib/creative-editor/contracts";
import type { CreativeEditorEligibility } from "@/lib/creative-editor/eligibility";
import type {
  EditorAssetOption,
  ReadonlyCreativeEditorPayload,
} from "@/lib/creative-editor/fabric/types";
import {
  applyCreativeEditOperation,
  CreativeEditError,
  type CreativeEditContext,
  type CreativeEditOperation,
  type TextFitResult,
} from "@/lib/creative-editor/operations";

import {
  CreativeCanvas,
  type CreativeCanvasHandle,
  type DirectCanvasTransform,
} from "./creative-canvas";
import { EditorSidebar } from "./editor-sidebar";
import { EditorToolbar } from "./editor-toolbar";
import { LayerPanel } from "./layer-panel";
import { MobileEditorTabs, type MobileEditorTab } from "./mobile-editor-tabs";

function operationId() {
  return crypto.randomUUID();
}

export function CreativeEditorShell({
  payload,
  eligibility,
}: {
  payload: ReadonlyCreativeEditorPayload;
  eligibility: CreativeEditorEligibility;
}) {
  const canvasRef = useRef<CreativeCanvasHandle>(null);
  const documentRef = useRef(payload.document);
  const [workingDocument, setWorkingDocument] = useState(payload.document);
  const [assetPreviews, setAssetPreviews] = useState(payload.assetPreviews);
  const [assetOptions, setAssetOptions] = useState(payload.assetOptions);
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null);
  const [editingLayerId, setEditingLayerId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [mobileTab, setMobileTab] = useState<MobileEditorTab | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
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

  const applyOperation = useCallback(
    (operation: CreativeEditOperation, context: CreativeEditContext = {}) => {
      try {
        const next = applyCreativeEditOperation(
          documentRef.current,
          operation,
          context,
        );
        documentRef.current = next;
        setWorkingDocument(next);
        setDirty(true);
        setError(null);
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
    [],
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

  function resetLayer() {
    const layer = activeLayer();
    if (!layer) return;
    applyOperation(
      {
        type: "RESET_LAYER",
        layerId: layer.id,
        previousValue: layer,
        requestedValue: "GENERATED_DOCUMENT",
        source: "DIRECT_CONTROL",
        clientOperationId: operationId(),
      },
      { resetDocument: payload.document },
    );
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

  const sidebar = (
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
      onReset={resetLayer}
      onAssetUploaded={addUploadedAsset}
    />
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
          {error ? (
            <div
              role="alert"
              className="absolute bottom-4 left-1/2 z-30 max-w-[min(90%,480px)] -translate-x-1/2 rounded-xl bg-[#8d321f] px-4 py-3 text-sm font-medium text-white shadow-xl"
            >
              {error}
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
          ) : (
            sidebar
          )}
        </section>
      ) : null}
    </div>
  );
}
