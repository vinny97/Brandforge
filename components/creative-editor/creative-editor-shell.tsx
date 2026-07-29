"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { X } from "lucide-react";

import type { CreativeEditorEligibility } from "@/lib/creative-editor/eligibility";
import type { ReadonlyCreativeEditorPayload } from "@/lib/creative-editor/fabric/types";

import { CreativeCanvas, type CreativeCanvasHandle } from "./creative-canvas";
import { EditorSidebar } from "./editor-sidebar";
import { EditorToolbar } from "./editor-toolbar";
import { LayerPanel } from "./layer-panel";
import { MobileEditorTabs, type MobileEditorTab } from "./mobile-editor-tabs";

export function CreativeEditorShell({
  payload,
  eligibility,
}: {
  payload: ReadonlyCreativeEditorPayload;
  eligibility: CreativeEditorEligibility;
}) {
  const canvasRef = useRef<CreativeCanvasHandle>(null);
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [mobileTab, setMobileTab] = useState<MobileEditorTab | null>(null);
  const selectedLayer = useMemo(
    () =>
      payload.document.layers.find((layer) => layer.id === selectedLayerId) ??
      null,
    [payload.document.layers, selectedLayerId],
  );
  const selectLayer = useCallback((layerId: string) => {
    setSelectedLayerId(layerId);
    canvasRef.current?.selectLayer(layerId);
  }, []);
  const onCanvasSelection = useCallback((layerId: string | null) => {
    setSelectedLayerId(layerId);
  }, []);
  const onZoomChange = useCallback((value: number) => setZoom(value), []);

  return (
    <div className="-m-4 flex min-h-[calc(100dvh-5rem)] flex-col overflow-hidden rounded-2xl border border-[#d8d5cd] bg-white sm:-m-5 lg:-m-6 lg:h-[calc(100dvh-3rem)] lg:min-h-0">
      <EditorToolbar
        projectId={payload.project.id}
        title={payload.project.title}
        versionNumber={payload.project.versionNumber}
        zoom={zoom}
        onZoomOut={() => canvasRef.current?.zoomOut()}
        onZoomIn={() => canvasRef.current?.zoomIn()}
        onFit={() => canvasRef.current?.fit()}
        onReset={() => canvasRef.current?.reset()}
      />
      <div className="grid min-h-0 flex-1 lg:grid-cols-[220px_minmax(0,1fr)_330px]">
        <aside className="hidden overflow-y-auto border-r border-[#dedbd3] bg-white p-3 lg:block">
          <LayerPanel
            layers={payload.document.layers}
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
            document={payload.document}
            assetPreviews={payload.assetPreviews}
            selectedLayerId={selectedLayerId}
            onSelectedLayerChange={onCanvasSelection}
            onZoomChange={onZoomChange}
          />
          <div className="pointer-events-none absolute left-3 top-3 rounded-full border border-white/70 bg-white/90 px-3 py-1.5 text-[11px] font-semibold text-[#65625b] shadow-sm">
            {eligibility.mode === "STRUCTURED"
              ? "Structured preview"
              : "Limited preview"}
          </div>
        </main>
        <aside className="hidden overflow-y-auto border-l border-[#dedbd3] bg-white p-4 lg:block">
          <EditorSidebar layer={selectedLayer} />
        </aside>
      </div>
      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {selectedLayer
          ? `${selectedLayer.name} selected. ${selectedLayer.semanticRole.replaceAll("_", " ")} layer.`
          : "No layer selected."}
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
              layers={payload.document.layers}
              selectedLayerId={selectedLayerId}
              onSelect={selectLayer}
            />
          ) : (
            <EditorSidebar
              layer={mobileTab === "INFO" ? selectedLayer : null}
            />
          )}
        </section>
      ) : null}
    </div>
  );
}
