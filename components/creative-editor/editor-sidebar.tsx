"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  ArrowCounterClockwise,
  ArrowDown,
  ArrowUp,
  CursorClick,
  Eye,
  EyeSlash,
  Lock,
  LockOpen,
  ShieldCheck,
} from "@phosphor-icons/react";

import { Button } from "@/components/ui/button";
import type {
  EditableCreativeDocumentV1,
  EditableCreativeLayerV1,
} from "@/lib/creative-editor/contracts";
import type { EditorAssetOption } from "@/lib/creative-editor/fabric/types";

import { EditorMediaTray } from "./editor-media-tray";

type Bounds = { x: number; y: number; width: number; height: number };
type Crop = { x: number; y: number; width: number; height: number };

function formatSemanticRole(role: string) {
  const clean = role.replaceAll("_", " ").toLowerCase();
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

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
    <label className="text-xs font-medium text-[#71717A]">
      {label}
      <input
        type="number"
        value={Math.round(value)}
        disabled={disabled}
        onChange={(event) => {
          const next = Number(event.target.value);
          if (Number.isFinite(next)) onCommit(next);
        }}
        className="mt-1 h-9 w-full rounded-lg border border-[rgba(24,24,27,0.12)] bg-white px-2.5 text-xs font-medium text-[#18181B] tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA5837] disabled:bg-[#F3F1EC] disabled:text-[#71717A]"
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
    <div className="space-y-4">
      <section aria-labelledby="selected-layer-heading">
        <p className="mb-2 text-xs font-medium text-[#71717A]">
          Selected layer
        </p>
        {layer ? (
          <div className="rounded-xl border border-[rgba(24,24,27,0.09)] bg-[#FAF9F7] p-3.5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="selected-layer-heading"
                  className="text-sm font-semibold tracking-[-0.015em] text-[#18181B]"
                >
                  {layer.name}
                </h2>
                <p className="mt-0.5 text-xs text-[#71717A]">
                  {formatSemanticRole(layer.semanticRole)}
                </p>
              </div>
              <div className="flex items-center gap-1.5 text-[#71717A]">
                {layer.locked ? (
                  <Lock size={15} weight="regular" aria-label="Locked" />
                ) : null}
                {layer.constraints.required ? (
                  <ShieldCheck
                    size={16}
                    weight="regular"
                    aria-label="Required"
                  />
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
                      className="h-8 rounded-lg border-[rgba(24,24,27,0.12)] bg-white text-xs font-medium text-[#18181B] hover:bg-[#F3F1EC]"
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
                      <AlignCenterHorizontal size={15} weight="regular" />{" "}
                      Centre
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 rounded-lg border-[rgba(24,24,27,0.12)] bg-white text-xs font-medium text-[#18181B] hover:bg-[#F3F1EC]"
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
                      <AlignCenterVertical size={15} weight="regular" /> Middle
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
                  <div className="space-y-3 border-t border-[rgba(24,24,27,0.09)] pt-3.5">
                    <label className="block text-xs font-medium text-[#52525B]">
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
                        className="mt-1.5 w-full resize-none rounded-lg border border-[rgba(24,24,27,0.12)] bg-white p-2.5 text-sm leading-5 text-[#18181B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA5837]"
                      />
                    </label>
                    <Button
                      type="button"
                      size="sm"
                      className="h-8 rounded-lg bg-[#18181B] px-3.5 text-xs font-semibold text-white hover:bg-[#27272A]"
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
                    <label className="block text-xs font-medium text-[#52525B]">
                      Font
                      <select
                        value={layer.text.fontToken}
                        disabled={!unlocked}
                        onChange={(event) => void onFont(event.target.value)}
                        className="mt-1.5 h-9 w-full rounded-lg border border-[rgba(24,24,27,0.12)] bg-white px-2.5 text-xs font-medium text-[#18181B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA5837]"
                      >
                        {layer.constraints.allowedFontTokens?.map((token) => (
                          <option key={token} value={token}>
                            {document.brandTokens.fonts[token] ?? token}
                          </option>
                        ))}
                      </select>
                    </label>
                    <div>
                      <p className="text-xs font-medium text-[#52525B]">
                        Colour
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {layer.constraints.allowedColourTokens?.map((token) => {
                          const isSelected = layer.text.colourToken === token;
                          return (
                            <button
                              key={token}
                              type="button"
                              disabled={!unlocked}
                              aria-label={`Use ${token}`}
                              aria-pressed={isSelected}
                              onClick={() => onColour("TEXT", token)}
                              className={`size-8 rounded-lg border-2 border-white transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA5837] disabled:opacity-50 ${
                                isSelected
                                  ? "ring-2 ring-[#EA5837] ring-offset-1"
                                  : "ring-1 ring-[rgba(24,24,27,0.16)] hover:scale-105"
                              }`}
                              style={{
                                background: document.brandTokens.colours[token],
                              }}
                            />
                          );
                        })}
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
                      <div className="space-y-3 border-t border-[rgba(24,24,27,0.09)] pt-3.5">
                        <label className="block text-xs font-medium text-[#52525B]">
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
                            className="mt-1.5 w-full accent-[#EA5837]"
                          />
                        </label>
                        <label className="block text-xs font-medium text-[#52525B]">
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
                            className="mt-1.5 w-full accent-[#EA5837]"
                          />
                        </label>
                        <label className="block text-xs font-medium text-[#52525B]">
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
                            className="mt-1.5 w-full accent-[#EA5837]"
                          />
                        </label>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-8 rounded-lg border-[rgba(24,24,27,0.12)] bg-white text-xs font-medium text-[#18181B] hover:bg-[#F3F1EC]"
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

                <div className="flex flex-wrap gap-1.5 border-t border-[rgba(24,24,27,0.09)] pt-3.5">
                  {layer.constraints.hideable ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8 rounded-lg border-[rgba(24,24,27,0.12)] bg-white px-2.5 text-xs font-medium text-[#18181B] hover:bg-[#F3F1EC]"
                      onClick={() => onVisibility(!layer.visible)}
                    >
                      {layer.visible ? (
                        <EyeSlash size={15} weight="regular" />
                      ) : (
                        <Eye size={15} weight="regular" />
                      )}
                      {layer.visible ? "Hide" : "Show"}
                    </Button>
                  ) : null}
                  {!layer.constraints.permanentlyLocked ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8 rounded-lg border-[rgba(24,24,27,0.12)] bg-white px-2.5 text-xs font-medium text-[#18181B] hover:bg-[#F3F1EC]"
                      onClick={() => onLock(!layer.locked)}
                    >
                      {layer.locked ? (
                        <LockOpen size={15} weight="regular" />
                      ) : (
                        <Lock size={15} weight="regular" />
                      )}
                      {layer.locked ? "Unlock" : "Lock"}
                    </Button>
                  ) : null}
                  {layer.constraints.reorderable ? (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 rounded-lg border-[rgba(24,24,27,0.12)] bg-white px-2.5 text-xs font-medium text-[#18181B] hover:bg-[#F3F1EC]"
                        onClick={() => onOrder("UP")}
                      >
                        <ArrowUp size={15} weight="regular" /> Forward
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 rounded-lg border-[rgba(24,24,27,0.12)] bg-white px-2.5 text-xs font-medium text-[#18181B] hover:bg-[#F3F1EC]"
                        onClick={() => onOrder("DOWN")}
                      >
                        <ArrowDown size={15} weight="regular" /> Back
                      </Button>
                    </>
                  ) : null}
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-8 rounded-lg px-2.5 text-xs font-medium text-[#52525B] hover:bg-[#F3F1EC] hover:text-[#18181B]"
                    onClick={() => onResetLayer("GENERATED_DOCUMENT")}
                  >
                    <ArrowCounterClockwise size={14} weight="regular" /> Reset
                    layer to generated
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-8 rounded-lg px-2.5 text-xs font-medium text-[#52525B] hover:bg-[#F3F1EC] hover:text-[#18181B]"
                    onClick={() => onResetLayer("SAVED_VERSION")}
                  >
                    <ArrowCounterClockwise size={14} weight="regular" /> Reset
                    layer to saved
                  </Button>
                </div>
              </div>
            ) : (
              <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
                {layer.type === "TEXT" ? (
                  <div className="col-span-2">
                    <dt className="text-[#71717A]">Content</dt>
                    <dd className="mt-1 font-medium text-[#18181B]">
                      {layer.text.value}
                    </dd>
                  </div>
                ) : null}
                <div>
                  <dt className="text-[#71717A]">Position</dt>
                  <dd className="mt-1 font-medium text-[#18181B] tabular-nums">
                    {Math.round(layer.geometry.x)},{" "}
                    {Math.round(layer.geometry.y)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#71717A]">Size</dt>
                  <dd className="mt-1 font-medium text-[#18181B] tabular-nums">
                    {Math.round(layer.geometry.width)} ×{" "}
                    {Math.round(layer.geometry.height)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#71717A]">Visibility</dt>
                  <dd className="mt-1 font-medium text-[#18181B]">
                    {layer.visible ? "Visible" : "Hidden"}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#71717A]">Editing</dt>
                  <dd className="mt-1 font-medium text-[#18181B]">Read-only</dd>
                </div>
              </dl>
            )}
          </div>
        ) : (
          <div className="flex flex-col items-center rounded-xl border border-dashed border-[rgba(24,24,27,0.14)] bg-[#FAF9F7] px-5 py-7 text-center">
            <span className="grid size-9 place-items-center rounded-lg border border-[rgba(24,24,27,0.09)] bg-white text-[#71717A]">
              <CursorClick size={18} weight="regular" />
            </span>
            <p className="mt-3 text-xs leading-5 text-[#52525B]">
              Select a layer on the canvas or in the layer list to inspect it.
            </p>
          </div>
        )}
      </section>
      {directManipulation ? (
        <section
          aria-labelledby="design-reset-heading"
          className="rounded-xl border border-[rgba(24,24,27,0.09)] bg-white p-3.5"
        >
          <h2
            id="design-reset-heading"
            className="text-xs font-semibold text-[#18181B]"
          >
            Reset design
          </h2>
          <p className="mt-1 text-xs leading-5 text-[#71717A]">
            Restore every layer from an explicit source. This can be undone.
          </p>
          <div className="mt-3 grid gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 rounded-lg border-[rgba(24,24,27,0.12)] bg-white text-xs font-medium text-[#18181B] hover:bg-[#F3F1EC]"
              onClick={() => onResetDesign("GENERATED_DOCUMENT")}
            >
              Reset to generated design
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 rounded-lg border-[rgba(24,24,27,0.12)] bg-white text-xs font-medium text-[#18181B] hover:bg-[#F3F1EC]"
              onClick={() => onResetDesign("SAVED_VERSION")}
            >
              Reset to saved version
            </Button>
          </div>
        </section>
      ) : null}
    </div>
  );
}
