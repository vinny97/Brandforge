"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";

type MaskEditorProps = {
  source: { url: string; width: number; height: number };
  enabled: boolean;
  onSubmit: (input: { instruction: string; mask: File }) => Promise<void>;
};

type Tool = "BRUSH" | "ERASER";

export function LocalizedMaskEditor({
  source,
  enabled,
  onSubmit,
}: MaskEditorProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const previousPoint = useRef<{ x: number; y: number } | null>(null);
  const [tool, setTool] = useState<Tool>("BRUSH");
  const [brushSize, setBrushSize] = useState(48);
  const [instruction, setInstruction] = useState("");
  const [history, setHistory] = useState<string[]>([]);
  const [redo, setRedo] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const saveSnapshot = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setHistory((current) => [
      ...current.slice(-9),
      canvas.toDataURL("image/png"),
    ]);
    setRedo([]);
  }, []);

  const restore = useCallback((snapshot: string) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const image = new Image();
    image.onload = () => {
      const context = canvas.getContext("2d");
      context?.clearRect(0, 0, canvas.width, canvas.height);
      context?.drawImage(image, 0, 0);
    };
    image.src = snapshot;
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = source.width;
    canvas.height = source.height;
    const context = canvas.getContext("2d");
    context?.clearRect(0, 0, canvas.width, canvas.height);
    setHistory([]);
    setRedo([]);
  }, [source.height, source.url, source.width]);

  const pointForEvent = useCallback(
    (event: React.PointerEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current!;
      const rect = canvas.getBoundingClientRect();
      return {
        x: ((event.clientX - rect.left) / rect.width) * canvas.width,
        y: ((event.clientY - rect.top) / rect.height) * canvas.height,
      };
    },
    [],
  );

  const drawTo = useCallback(
    (point: { x: number; y: number }) => {
      const canvas = canvasRef.current;
      const context = canvas?.getContext("2d");
      if (!canvas || !context) return;
      const previous = previousPoint.current ?? point;
      context.save();
      context.globalCompositeOperation =
        tool === "ERASER" ? "destination-out" : "source-over";
      context.strokeStyle = "rgba(255,255,255,1)";
      context.lineCap = "round";
      context.lineJoin = "round";
      context.lineWidth = brushSize;
      context.beginPath();
      context.moveTo(previous.x, previous.y);
      context.lineTo(point.x, point.y);
      context.stroke();
      context.restore();
      previousPoint.current = point;
    },
    [brushSize, tool],
  );

  const undo = () => {
    const canvas = canvasRef.current;
    if (!canvas || !history.length) return;
    const current = canvas.toDataURL("image/png");
    const previous = history.at(-1)!;
    setHistory((items) => items.slice(0, -1));
    setRedo((items) => [...items, current]);
    restore(previous);
  };

  const redoLast = () => {
    const canvas = canvasRef.current;
    if (!canvas || !redo.length) return;
    const current = canvas.toDataURL("image/png");
    const next = redo.at(-1)!;
    setRedo((items) => items.slice(0, -1));
    setHistory((items) => [...items, current]);
    restore(next);
  };

  const reset = () => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    saveSnapshot();
    context.clearRect(0, 0, canvas.width, canvas.height);
  };

  async function submit() {
    const canvas = canvasRef.current;
    if (!canvas || !instruction.trim() || !enabled) return;
    setBusy(true);
    try {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/png"),
      );
      if (!blob) throw new Error("The edit mask could not be prepared.");
      await onSubmit({
        instruction: instruction.trim(),
        mask: new File([blob], "localized-edit-mask.png", {
          type: "image/png",
        }),
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-xl border border-[#dedbd3] bg-[#fcfbf8] p-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-[#18181B]">
            Edit an image area
          </h2>
          <p className="mt-1 text-xs leading-5 text-[#71717A]">
            Paint only the area to change. Everything outside your mask is
            protected.
          </p>
        </div>
        <span className="shrink-0 rounded-md border border-[rgba(24,24,27,0.09)] bg-white px-2 py-0.5 text-[11px] font-medium text-[#52525B]">
          Manual mask
        </span>
      </div>
      <div className="relative mt-3 overflow-hidden rounded-lg border border-[rgba(24,24,27,0.12)] bg-[#F3F1EC]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={source.url}
          alt="Selected source"
          className="block h-auto w-full"
        />
        <canvas
          ref={canvasRef}
          aria-label="Localized edit mask"
          className="absolute inset-0 h-full w-full touch-none bg-[#EA5837]/15"
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            saveSnapshot();
            drawingRef.current = true;
            previousPoint.current = pointForEvent(event);
            drawTo(previousPoint.current);
          }}
          onPointerMove={(event) => {
            if (drawingRef.current) drawTo(pointForEvent(event));
          }}
          onPointerUp={() => {
            drawingRef.current = false;
            previousPoint.current = null;
          }}
        />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <Button
          size="sm"
          type="button"
          variant={tool === "BRUSH" ? "default" : "outline"}
          className={`h-8 rounded-lg px-3 text-xs ${
            tool === "BRUSH"
              ? "bg-[#18181B] text-white hover:bg-[#27272A]"
              : "border-[rgba(24,24,27,0.12)] text-[#52525B]"
          }`}
          onClick={() => setTool("BRUSH")}
        >
          Brush
        </Button>
        <Button
          size="sm"
          type="button"
          variant={tool === "ERASER" ? "default" : "outline"}
          className={`h-8 rounded-lg px-3 text-xs ${
            tool === "ERASER"
              ? "bg-[#18181B] text-white hover:bg-[#27272A]"
              : "border-[rgba(24,24,27,0.12)] text-[#52525B]"
          }`}
          onClick={() => setTool("ERASER")}
        >
          Eraser
        </Button>
        <label className="ml-auto flex items-center gap-2 text-xs text-[#52525B]">
          Size
          <input
            aria-label="Brush size"
            type="range"
            min="12"
            max="180"
            value={brushSize}
            className="w-20 accent-[#EA5837]"
            onChange={(event) => setBrushSize(Number(event.target.value))}
          />
        </label>
        <div className="flex w-full items-center justify-end gap-3 pt-1">
          <button
            type="button"
            className="text-xs font-medium text-[#52525B] hover:text-[#18181B] disabled:opacity-40"
            disabled={!history.length}
            onClick={undo}
          >
            Undo
          </button>
          <button
            type="button"
            className="text-xs font-medium text-[#52525B] hover:text-[#18181B] disabled:opacity-40"
            disabled={!redo.length}
            onClick={redoLast}
          >
            Redo
          </button>
          <button
            type="button"
            className="text-xs font-medium text-[#52525B] hover:text-[#18181B]"
            onClick={reset}
          >
            Clear
          </button>
        </div>
      </div>
      <label className="mt-3 block text-xs font-medium text-[#52525B]">
        Describe the change
        <textarea
          value={instruction}
          onChange={(event) => setInstruction(event.target.value)}
          placeholder="For example: remove the reflection on the bottle."
          className="mt-1.5 min-h-20 w-full resize-none rounded-lg border border-[rgba(24,24,27,0.12)] bg-white p-2.5 text-sm font-normal text-[#18181B] placeholder:text-[#A1A1AA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA5837]"
        />
      </label>
      <Button
        className="mt-3 h-9 w-full rounded-lg bg-[#EA5837] text-xs font-semibold text-white hover:bg-[#D44828]"
        type="button"
        disabled={!enabled || !instruction.trim() || busy}
        onClick={() => void submit()}
      >
        {busy ? "Checking edit…" : "Apply localized edit"}
      </Button>
    </section>
  );
}
