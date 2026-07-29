"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  ArrowDown,
  ArrowUp,
  Bot,
  Eye,
  EyeOff,
  Lock,
  RotateCcw,
  ShieldCheck,
  Unlock,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import type {
  EditableCreativeDocumentV1,
  EditableCreativeLayerV1,
} from "@/lib/creative-editor/contracts";
import type { EditorAssetOption } from "@/lib/creative-editor/fabric/types";

import { EditorMediaTray } from "./editor-media-tray";

type Bounds = { x: number; y: number; width: number; height: number };
type Crop = { x: number; y: number; width: number; height: number };

function NumericField({
  label,
  value,
  disabled,
  onCommit,
}: {
  label: string;
  value: number;
  disabled?: boolean;
  onCommit: (value: number) => void;
}) {
  return (
    <label className="text-xs text-[#77746d]">
      {label}
      <input
        type="number"
        value={Math.round(value)}
        disabled={disabled}
        onChange={(event) => {
          const next = Number(event.target.value);
          if (Number.isFinite(next)) onCommit(next);
        }}
        className="mt-1 h-10 w-full rounded-lg border border-[#dcd9d1] bg-white px-3 font-medium text-[#292825] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff5c35] disabled:bg-[#efede8]"
      />
    </label>
  );
}

export function EditorSidebar({
  document,
  layer,
  directManipulation,
  editingLayerId,
  assets,
  projectId,
  onMove,
  onResize,
  onRotate,
  onText,
  onFont,
  onColour,
  onReplaceImage,
  onCrop,
  onVisibility,
  onLock,
  onOrder,
  onResetLayer,
  onResetDesign,
  onAssetUploaded,
}: {
  document: EditableCreativeDocumentV1;
  layer: EditableCreativeLayerV1 | null;
  directManipulation: boolean;
  editingLayerId: string | null;
  assets: EditorAssetOption[];
  projectId: string;
  onMove: (position: { x: number; y: number }) => void;
  onResize: (bounds: Bounds) => void;
  onRotate: (rotation: number) => void;
  onText: (value: string) => Promise<boolean>;
  onFont: (token: string) => Promise<boolean>;
  onColour: (
    target: "TEXT" | "BACKGROUND" | "FILL" | "STROKE",
    token: string,
  ) => void;
  onReplaceImage: (asset: EditorAssetOption) => void;
  onCrop: (crop: Crop) => void;
  onVisibility: (visible: boolean) => void;
  onLock: (locked: boolean) => void;
  onOrder: (direction: "UP" | "DOWN") => void;
  onResetLayer: (source: "GENERATED_DOCUMENT" | "SAVED_VERSION") => void;
  onResetDesign: (source: "GENERATED_DOCUMENT" | "SAVED_VERSION") => void;
  onAssetUploaded: (asset: EditorAssetOption) => void;
}) {
  const [textDraft, setTextDraft] = useState(
    layer?.type === "TEXT" ? layer.text.value : "",
  );
  const [textBusy, setTextBusy] = useState(false);
  const textRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (layer?.id === editingLayerId) textRef.current?.focus();
  }, [editingLayerId, layer?.id]);

  const cropModel = useMemo(() => {
    if (layer?.type !== "IMAGE") return null;
    const ratio = layer.image.crop.width / layer.image.crop.height;
    const maximum =
      ratio >= 1
        ? { width: 1, height: 1 / ratio }
        : { width: ratio, height: 1 };
    const zoom = maximum.width / layer.image.crop.width;
    return {
      ratio,
      maximum,
      zoom,
      focalX: layer.image.crop.x + layer.image.crop.width / 2,
      focalY: layer.image.crop.y + layer.image.crop.height / 2,
    };
  }, [layer]);

  function updateCrop(input: {
    zoom?: number;
    focalX?: number;
    focalY?: number;
  }) {
    if (!cropModel) return;
    const zoom = input.zoom ?? cropModel.zoom;
    const width = cropModel.maximum.width / zoom;
    const height = cropModel.maximum.height / zoom;
    const focalX = input.focalX ?? cropModel.focalX;
    const focalY = input.focalY ?? cropModel.focalY;
    onCrop({
      x: Math.max(0, Math.min(1 - width, focalX - width / 2)),
      y: Math.max(0, Math.min(1 - height, focalY - height / 2)),
      width,
      height,
    });
  }

  const canEdit = Boolean(directManipulation && layer);
  const unlocked = Boolean(canEdit && layer && !layer.locked);

  return (
    <div className="space-y-5">
      <section aria-labelledby="selected-layer-heading">
        <p className="mb-2 text-[11px] font-bold uppercase tracking-[.13em] text-[#8a867d]">
          Selected layer
        </p>
        {layer ? (
          <div className="rounded-2xl border border-[#e7e4dd] bg-[#faf9f6] p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="selected-layer-heading"
                  className="font-semibold tracking-[-.02em]"
                >
                  {layer.name}
                </h2>
                <p className="mt-1 text-xs text-[#77746d]">
                  {layer.semanticRole.replaceAll("_", " ")}
                </p>
              </div>
              <div className="flex gap-1 text-[#77746d]">
                {layer.locked ? <Lock size={16} aria-label="Locked" /> : null}
                {layer.constraints.required ? (
                  <ShieldCheck size={17} aria-label="Required" />
                ) : null}
              </div>
            </div>

            {directManipulation ? (
              <div className="mt-4 space-y-4">
                <div className="grid grid-cols-2 gap-2">
                  <NumericField
                    label="X"
                    value={layer.geometry.x}
                    disabled={!unlocked || !layer.constraints.movable}
                    onCommit={(x) => onMove({ x, y: layer.geometry.y })}
                  />
                  <NumericField
                    label="Y"
                    value={layer.geometry.y}
                    disabled={!unlocked || !layer.constraints.movable}
                    onCommit={(y) => onMove({ x: layer.geometry.x, y })}
                  />
                  <NumericField
                    label="Width"
                    value={layer.geometry.width}
                    disabled={!unlocked || !layer.constraints.resizable}
                    onCommit={(width) =>
                      onResize({
                        ...layer.geometry,
                        width,
                        height:
                          layer.type === "IMAGE"
                            ? width /
                              (layer.geometry.width / layer.geometry.height)
                            : layer.geometry.height,
                      })
                    }
                  />
                  <NumericField
                    label="Height"
                    value={layer.geometry.height}
                    disabled={!unlocked || !layer.constraints.resizable}
                    onCommit={(height) =>
                      onResize({
                        ...layer.geometry,
                        width:
                          layer.type === "IMAGE"
                            ? height *
                              (layer.geometry.width / layer.geometry.height)
                            : layer.geometry.width,
                        height,
                      })
                    }
                  />
                </div>
                {layer.constraints.movable ? (
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!unlocked}
                      onClick={() =>
                        onMove({
                          x:
                            document.format.width / 2 -
                            layer.geometry.width / 2,
                          y: layer.geometry.y,
                        })
                      }
                    >
                      <AlignCenterHorizontal size={15} /> Centre
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!unlocked}
                      onClick={() =>
                        onMove({
                          x: layer.geometry.x,
                          y:
                            document.format.height / 2 -
                            layer.geometry.height / 2,
                        })
                      }
                    >
                      <AlignCenterVertical size={15} /> Middle
                    </Button>
                  </div>
                ) : null}
                {layer.constraints.rotatable ? (
                  <NumericField
                    label="Rotation"
                    value={layer.geometry.rotation}
                    disabled={!unlocked}
                    onCommit={onRotate}
                  />
                ) : null}

                {layer.type === "TEXT" ? (
                  <div className="space-y-3">
                    <label className="block text-xs font-semibold text-[#5f5c55]">
                      Text
                      <textarea
                        ref={textRef}
                        value={textDraft}
                        disabled={!unlocked}
                        rows={4}
                        maxLength={2_200}
                        onChange={(event) => setTextDraft(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === "Escape") {
                            setTextDraft(layer.text.value);
                            event.currentTarget.blur();
                          }
                        }}
                        className="mt-1 w-full resize-none rounded-xl border border-[#dcd9d1] bg-white p-3 text-sm leading-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff5c35]"
                      />
                    </label>
                    <Button
                      type="button"
                      size="sm"
                      disabled={
                        !unlocked || textBusy || textDraft === layer.text.value
                      }
                      onClick={async () => {
                        setTextBusy(true);
                        const applied = await onText(textDraft);
                        if (!applied) setTextDraft(layer.text.value);
                        setTextBusy(false);
                      }}
                    >
                      {textBusy ? "Checking fit…" : "Apply text"}
                    </Button>
                    <label className="block text-xs font-semibold text-[#5f5c55]">
                      Font
                      <select
                        value={layer.text.fontToken}
                        disabled={!unlocked}
                        onChange={(event) => void onFont(event.target.value)}
                        className="mt-1 h-10 w-full rounded-lg border border-[#dcd9d1] bg-white px-3"
                      >
                        {layer.constraints.allowedFontTokens?.map((token) => (
                          <option key={token} value={token}>
                            {document.brandTokens.fonts[token] ?? token}
                          </option>
                        ))}
                      </select>
                    </label>
                    <div>
                      <p className="text-xs font-semibold text-[#5f5c55]">
                        Colour
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {layer.constraints.allowedColourTokens?.map((token) => (
                          <button
                            key={token}
                            type="button"
                            disabled={!unlocked}
                            aria-label={`Use ${token}`}
                            aria-pressed={layer.text.colourToken === token}
                            onClick={() => onColour("TEXT", token)}
                            className="size-9 rounded-full border-2 border-white shadow-[0_0_0_1px_#cbc7bd] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff5c35] disabled:opacity-50"
                            style={{
                              background: document.brandTokens.colours[token],
                            }}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                ) : null}

                {layer.type === "IMAGE" &&
                layer.constraints.replaceable &&
                unlocked ? (
                  <>
                    <EditorMediaTray
                      projectId={projectId}
                      assets={assets}
                      selectedAssetId={layer.image.assetId}
                      onSelect={onReplaceImage}
                      onUploaded={onAssetUploaded}
                    />
                    {cropModel ? (
                      <div className="space-y-3">
                        <label className="block text-xs font-semibold text-[#5f5c55]">
                          Crop zoom
                          <input
                            type="range"
                            min="1"
                            max="4"
                            step="0.05"
                            value={cropModel.zoom}
                            onChange={(event) =>
                              updateCrop({
                                zoom: Number(event.target.value),
                              })
                            }
                            className="mt-2 w-full accent-[#ff5c35]"
                          />
                        </label>
                        <label className="block text-xs font-semibold text-[#5f5c55]">
                          Horizontal focus
                          <input
                            type="range"
                            min="0"
                            max="1"
                            step="0.01"
                            value={cropModel.focalX}
                            onChange={(event) =>
                              updateCrop({
                                focalX: Number(event.target.value),
                              })
                            }
                            className="mt-2 w-full accent-[#ff5c35]"
                          />
                        </label>
                        <label className="block text-xs font-semibold text-[#5f5c55]">
                          Vertical focus
                          <input
                            type="range"
                            min="0"
                            max="1"
                            step="0.01"
                            value={cropModel.focalY}
                            onChange={(event) =>
                              updateCrop({
                                focalY: Number(event.target.value),
                              })
                            }
                            className="mt-2 w-full accent-[#ff5c35]"
                          />
                        </label>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            onCrop({ x: 0, y: 0, width: 1, height: 1 })
                          }
                        >
                          Reset crop
                        </Button>
                      </div>
                    ) : null}
                  </>
                ) : null}

                <div className="flex flex-wrap gap-2 border-t border-[#e4e1d9] pt-4">
                  {layer.constraints.hideable ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => onVisibility(!layer.visible)}
                    >
                      {layer.visible ? <EyeOff size={15} /> : <Eye size={15} />}
                      {layer.visible ? "Hide" : "Show"}
                    </Button>
                  ) : null}
                  {!layer.constraints.permanentlyLocked ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => onLock(!layer.locked)}
                    >
                      {layer.locked ? <Unlock size={15} /> : <Lock size={15} />}
                      {layer.locked ? "Unlock" : "Lock"}
                    </Button>
                  ) : null}
                  {layer.constraints.reorderable ? (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => onOrder("UP")}
                      >
                        <ArrowUp size={15} /> Forward
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => onOrder("DOWN")}
                      >
                        <ArrowDown size={15} /> Back
                      </Button>
                    </>
                  ) : null}
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => onResetLayer("GENERATED_DOCUMENT")}
                  >
                    <RotateCcw size={15} /> Reset layer to generated
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => onResetLayer("SAVED_VERSION")}
                  >
                    <RotateCcw size={15} /> Reset layer to saved
                  </Button>
                </div>
              </div>
            ) : (
              <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
                {layer.type === "TEXT" ? (
                  <div className="col-span-2">
                    <dt className="text-[#8a867d]">Content</dt>
                    <dd className="mt-1 font-medium">{layer.text.value}</dd>
                  </div>
                ) : null}
                <div>
                  <dt className="text-[#8a867d]">Position</dt>
                  <dd className="mt-1 font-medium">
                    {Math.round(layer.geometry.x)},{" "}
                    {Math.round(layer.geometry.y)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#8a867d]">Size</dt>
                  <dd className="mt-1 font-medium">
                    {Math.round(layer.geometry.width)} ×{" "}
                    {Math.round(layer.geometry.height)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#8a867d]">Visibility</dt>
                  <dd className="mt-1 font-medium">
                    {layer.visible ? "Visible" : "Hidden"}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#8a867d]">Editing</dt>
                  <dd className="mt-1 font-medium">Read-only</dd>
                </div>
              </dl>
            )}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-[#dcd9d1] p-5 text-sm leading-6 text-[#77746d]">
            Select a layer on the canvas or in the layer list to inspect it.
          </div>
        )}
      </section>
      {directManipulation ? (
        <section
          aria-labelledby="design-reset-heading"
          className="rounded-2xl border border-[#e7e4dd] p-4"
        >
          <h2 id="design-reset-heading" className="text-sm font-semibold">
            Reset design
          </h2>
          <p className="mt-1 text-xs leading-5 text-[#8a867d]">
            Restore every layer from an explicit source. This can be undone.
          </p>
          <div className="mt-3 grid gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onResetDesign("GENERATED_DOCUMENT")}
            >
              Reset to generated design
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onResetDesign("SAVED_VERSION")}
            >
              Reset to saved version
            </Button>
          </div>
        </section>
      ) : null}
      <section
        aria-labelledby="ask-brandforge-heading"
        className="rounded-2xl border border-[#e7e4dd] p-4"
      >
        <div className="flex items-center gap-2">
          <span className="grid size-8 place-items-center rounded-full bg-[#fff0eb] text-[#d84827]">
            <Bot size={17} aria-hidden="true" />
          </span>
          <div>
            <h2 id="ask-brandforge-heading" className="text-sm font-semibold">
              Ask BrandForge
            </h2>
            <p className="text-xs text-[#8a867d]">Coming in a later phase</p>
          </div>
        </div>
        <textarea
          disabled
          aria-label="Ask BrandForge"
          placeholder="Describe what you want to change…"
          className="mt-4 min-h-24 w-full resize-none rounded-xl border border-[#e4e1d9] bg-[#f5f3ee] p-3 text-sm placeholder:text-[#9b978f]"
        />
      </section>
    </div>
  );
}
