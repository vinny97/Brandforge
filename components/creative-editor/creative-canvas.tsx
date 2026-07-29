"use client";

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";

import type { EditableCreativeDocumentV1 } from "@/lib/creative-editor/contracts";
import { editorFontTokens } from "@/lib/creative-editor/font-registry";
import { createFabricCanvasFromDocument } from "@/lib/creative-editor/fabric/adapter";
import { loadFabricBrowserRuntime } from "@/lib/creative-editor/fabric/runtime-loader";
import {
  calculateFitViewport,
  clampEditorZoom,
  EDITOR_ZOOM_STEP,
  zoomAroundPoint,
} from "@/lib/creative-editor/fabric/viewport";
import type {
  FabricAssetPreview,
  FabricObjectHandle,
  FabricFontResolution,
} from "@/lib/creative-editor/fabric/types";

type ViewportTransform = [number, number, number, number, number, number];
type FabricCanvasEvent = {
  selected?: FabricObjectHandle[];
  e: Event;
  target?: FabricObjectHandle;
};
type EditorCanvas = {
  upperCanvasEl: HTMLCanvasElement;
  viewportTransform: ViewportTransform;
  defaultCursor: string;
  add: (object: FabricObjectHandle) => unknown;
  clear: () => unknown;
  renderAll: () => unknown;
  requestRenderAll: () => unknown;
  getZoom: () => number;
  getCenterPoint: () => { x: number; y: number };
  getActiveObject: () => FabricObjectHandle | undefined;
  setActiveObject: (object: FabricObjectHandle) => unknown;
  discardActiveObject: () => unknown;
  setViewportTransform: (transform: ViewportTransform) => unknown;
  setDimensions: (dimensions: { width: number; height: number }) => unknown;
  on: (
    eventName: string,
    handler: (event: FabricCanvasEvent) => void,
  ) => unknown;
  dispose: () => Promise<unknown>;
};
type FabricBrowserRuntime = {
  Canvas: new (
    element: HTMLCanvasElement,
    options: Record<string, unknown>,
  ) => EditorCanvas;
};

export type CreativeCanvasHandle = {
  fit: () => void;
  reset: () => void;
  zoomIn: () => void;
  zoomOut: () => void;
  selectLayer: (layerId: string) => void;
};

type Props = {
  document: EditableCreativeDocumentV1;
  assetPreviews: Record<string, FabricAssetPreview>;
  selectedLayerId: string | null;
  onSelectedLayerChange: (layerId: string | null) => void;
  onZoomChange: (zoom: number) => void;
};

type CanvasRuntime = {
  canvas: EditorCanvas;
  objects: Map<string, FabricObjectHandle>;
  fit: () => void;
};

const fontById = new Map(editorFontTokens().map((font) => [font.id, font]));

export const CreativeCanvas = forwardRef<CreativeCanvasHandle, Props>(
  function CreativeCanvas(
    {
      document: creativeDocument,
      assetPreviews,
      selectedLayerId,
      onSelectedLayerChange,
      onZoomChange,
    },
    ref,
  ) {
    const canvasElementRef = useRef<HTMLCanvasElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    const runtimeRef = useRef<CanvasRuntime | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);

    function applyZoom(nextZoom: number) {
      const canvas = runtimeRef.current?.canvas;
      if (!canvas) return;
      const current = canvas.getZoom();
      const centre = canvas.getCenterPoint();
      const transform = canvas.viewportTransform;
      const next = zoomAroundPoint({
        currentZoom: current,
        nextZoom,
        x: centre.x,
        y: centre.y,
        translateX: transform[4],
        translateY: transform[5],
      });
      canvas.setViewportTransform([
        next.zoom,
        0,
        0,
        next.zoom,
        next.translateX,
        next.translateY,
      ]);
      canvas.requestRenderAll();
      onZoomChange(next.zoom);
    }

    useImperativeHandle(ref, () => ({
      fit: () => runtimeRef.current?.fit(),
      reset: () => {
        const canvas = runtimeRef.current?.canvas;
        if (!canvas) return;
        canvas.setViewportTransform([1, 0, 0, 1, 0, 0]);
        canvas.requestRenderAll();
        onZoomChange(1);
      },
      zoomIn: () =>
        applyZoom(
          (runtimeRef.current?.canvas.getZoom() ?? 1) * EDITOR_ZOOM_STEP,
        ),
      zoomOut: () =>
        applyZoom(
          (runtimeRef.current?.canvas.getZoom() ?? 1) / EDITOR_ZOOM_STEP,
        ),
      selectLayer: (layerId) => {
        const runtime = runtimeRef.current;
        const object = runtime?.objects.get(layerId);
        if (!runtime || !object) return;
        runtime.canvas.setActiveObject(object);
        runtime.canvas.requestRenderAll();
        onSelectedLayerChange(layerId);
      },
    }));

    useEffect(() => {
      const element = canvasElementRef.current;
      const container = containerRef.current;
      if (!element || !container) return;
      let cancelled = false;
      let cleanupAdapter: (() => void) | undefined;
      let observer: ResizeObserver | undefined;
      let removePointerListeners: (() => void) | undefined;

      async function initialise() {
        try {
          const fabric =
            (await loadFabricBrowserRuntime()) as unknown as FabricBrowserRuntime;
          if (cancelled) return;
          const canvas = new fabric.Canvas(element!, {
            preserveObjectStacking: true,
            selection: false,
            backgroundColor:
              creativeDocument.brandTokens.colours["brand.background"],
          });
          canvas.upperCanvasEl.setAttribute(
            "aria-label",
            `${creativeDocument.brandTokens.name} creative preview. Read-only canvas.`,
          );
          canvas.upperCanvasEl.setAttribute("role", "img");
          canvas.upperCanvasEl.style.touchAction = "none";

          const resolveAsset = async (assetId: string) => {
            const preview = assetPreviews[assetId];
            if (!preview) throw new Error("Preview asset is unavailable.");
            return preview;
          };
          const resolveFont = async (
            tokenId: string,
            weight: number,
          ): Promise<FabricFontResolution> => {
            const token = fontById.get(tokenId);
            if (!token) return { family: "Arial", fallback: "sans-serif" };
            try {
              await globalThis.document.fonts?.load(
                `${weight} 16px ${token.browserFontFamily}`,
              );
              return {
                family: token.browserFontFamily,
                fallback: token.fallback,
              };
            } catch {
              return { family: token.fallback, fallback: token.fallback };
            }
          };
          const adapter = await createFabricCanvasFromDocument(
            canvas,
            creativeDocument,
            resolveAsset,
            resolveFont,
          );
          if (cancelled) {
            adapter.dispose();
            void canvas.dispose();
            return;
          }
          cleanupAdapter = adapter.dispose;

          const fit = () => {
            const rect = container!.getBoundingClientRect();
            canvas.setDimensions({
              width: Math.max(1, Math.floor(rect.width)),
              height: Math.max(1, Math.floor(rect.height)),
            });
            const viewport = calculateFitViewport({
              documentWidth: creativeDocument.format.width,
              documentHeight: creativeDocument.format.height,
              viewportWidth: rect.width,
              viewportHeight: rect.height,
              padding: rect.width < 640 ? 20 : 64,
            });
            canvas.setViewportTransform([
              viewport.zoom,
              0,
              0,
              viewport.zoom,
              viewport.x,
              viewport.y,
            ]);
            canvas.requestRenderAll();
            onZoomChange(viewport.zoom);
          };
          runtimeRef.current = {
            canvas,
            objects: adapter.objectByLayerId,
            fit,
          };
          fit();
          observer = new ResizeObserver(fit);
          observer.observe(container!);

          canvas.on("selection:created", ({ selected }) => {
            const object = selected?.[0];
            onSelectedLayerChange(object?.documentLayerId ?? null);
          });
          canvas.on("selection:updated", ({ selected }) => {
            const object = selected?.[0];
            onSelectedLayerChange(object?.documentLayerId ?? null);
          });
          canvas.on("selection:cleared", () => onSelectedLayerChange(null));

          let pan:
            | {
                x: number;
                y: number;
                transform: ViewportTransform;
                moved: boolean;
              }
            | undefined;
          canvas.on("mouse:down", ({ e, target }) => {
            const pointer = e as PointerEvent;
            if (target && !pointer.altKey && pointer.button !== 1) return;
            pan = {
              x: pointer.clientX,
              y: pointer.clientY,
              transform: [...canvas.viewportTransform] as ViewportTransform,
              moved: false,
            };
            canvas.defaultCursor = "grabbing";
          });
          canvas.on("mouse:move", ({ e }) => {
            if (!pan) return;
            const pointer = e as PointerEvent;
            const dx = pointer.clientX - pan.x;
            const dy = pointer.clientY - pan.y;
            pan.moved ||= Math.abs(dx) + Math.abs(dy) > 3;
            const transform = [...pan.transform] as ViewportTransform;
            transform[4] += dx;
            transform[5] += dy;
            canvas.setViewportTransform(transform);
            canvas.requestRenderAll();
          });
          canvas.on("mouse:up", () => {
            canvas.defaultCursor = "default";
            pan = undefined;
          });
          canvas.on("mouse:wheel", ({ e }) => {
            const wheel = e as WheelEvent;
            if (!wheel.ctrlKey && !wheel.metaKey) return;
            wheel.preventDefault();
            wheel.stopPropagation();
            const transform = canvas.viewportTransform;
            const next = zoomAroundPoint({
              currentZoom: canvas.getZoom(),
              nextZoom: canvas.getZoom() * 0.999 ** wheel.deltaY,
              x: wheel.offsetX,
              y: wheel.offsetY,
              translateX: transform[4],
              translateY: transform[5],
            });
            canvas.setViewportTransform([
              next.zoom,
              0,
              0,
              next.zoom,
              next.translateX,
              next.translateY,
            ]);
            canvas.requestRenderAll();
            onZoomChange(next.zoom);
          });

          const activePointers = new Map<number, { x: number; y: number }>();
          let pinchDistance = 0;
          let pinchZoom = 1;
          const pointerDown = (event: PointerEvent) => {
            activePointers.set(event.pointerId, {
              x: event.clientX,
              y: event.clientY,
            });
            if (activePointers.size === 2) {
              const [first, second] = [...activePointers.values()];
              pinchDistance = Math.hypot(
                second!.x - first!.x,
                second!.y - first!.y,
              );
              pinchZoom = canvas.getZoom();
            }
          };
          const pointerMove = (event: PointerEvent) => {
            if (!activePointers.has(event.pointerId)) return;
            activePointers.set(event.pointerId, {
              x: event.clientX,
              y: event.clientY,
            });
            if (activePointers.size !== 2 || pinchDistance <= 0) return;
            const [first, second] = [...activePointers.values()];
            const distance = Math.hypot(
              second!.x - first!.x,
              second!.y - first!.y,
            );
            const rect = canvas.upperCanvasEl.getBoundingClientRect();
            const x = (first!.x + second!.x) / 2 - rect.left;
            const y = (first!.y + second!.y) / 2 - rect.top;
            const transform = canvas.viewportTransform;
            const next = zoomAroundPoint({
              currentZoom: canvas.getZoom(),
              nextZoom: clampEditorZoom(pinchZoom * (distance / pinchDistance)),
              x,
              y,
              translateX: transform[4],
              translateY: transform[5],
            });
            canvas.setViewportTransform([
              next.zoom,
              0,
              0,
              next.zoom,
              next.translateX,
              next.translateY,
            ]);
            canvas.requestRenderAll();
            onZoomChange(next.zoom);
          };
          const pointerUp = (event: PointerEvent) => {
            activePointers.delete(event.pointerId);
            if (activePointers.size < 2) pinchDistance = 0;
          };
          canvas.upperCanvasEl.addEventListener("pointerdown", pointerDown);
          canvas.upperCanvasEl.addEventListener("pointermove", pointerMove);
          canvas.upperCanvasEl.addEventListener("pointerup", pointerUp);
          canvas.upperCanvasEl.addEventListener("pointercancel", pointerUp);
          removePointerListeners = () => {
            canvas.upperCanvasEl.removeEventListener(
              "pointerdown",
              pointerDown,
            );
            canvas.upperCanvasEl.removeEventListener(
              "pointermove",
              pointerMove,
            );
            canvas.upperCanvasEl.removeEventListener("pointerup", pointerUp);
            canvas.upperCanvasEl.removeEventListener(
              "pointercancel",
              pointerUp,
            );
          };
        } catch {
          if (!cancelled)
            setLoadError(
              "The structured preview could not be displayed. Return to the project inspector to view the final image.",
            );
        }
      }
      void initialise();
      return () => {
        cancelled = true;
        observer?.disconnect();
        removePointerListeners?.();
        cleanupAdapter?.();
        const canvas = runtimeRef.current?.canvas;
        runtimeRef.current = null;
        if (canvas) void canvas.dispose();
      };
    }, [assetPreviews, creativeDocument, onSelectedLayerChange, onZoomChange]);

    useEffect(() => {
      const runtime = runtimeRef.current;
      if (!runtime) return;
      if (!selectedLayerId) {
        runtime.canvas.discardActiveObject();
        runtime.canvas.requestRenderAll();
        return;
      }
      const object = runtime.objects.get(selectedLayerId);
      if (object && runtime.canvas.getActiveObject() !== object) {
        runtime.canvas.setActiveObject(object);
        runtime.canvas.requestRenderAll();
      }
    }, [selectedLayerId]);

    return (
      <div
        ref={containerRef}
        className="relative size-full min-h-[440px] overflow-hidden bg-[#deddd8] [background-image:radial-gradient(#c3c1ba_1px,transparent_1px)] [background-size:18px_18px] max-lg:min-h-[calc(100dvh-15rem)]"
      >
        <canvas ref={canvasElementRef} />
        {loadError ? (
          <div
            role="alert"
            className="absolute inset-5 grid place-items-center rounded-2xl border border-[#e4e1d9] bg-white/95 p-8 text-center text-sm leading-6 text-[#5f5c55]"
          >
            {loadError}
          </div>
        ) : null}
      </div>
    );
  },
);
