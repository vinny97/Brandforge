"use client";

import { Eye, EyeOff, Lock, ShieldCheck } from "lucide-react";

import type { EditableCreativeLayerV1 } from "@/lib/creative-editor/contracts";

export function LayerPanel({
  layers,
  selectedLayerId,
  onSelect,
}: {
  layers: EditableCreativeLayerV1[];
  selectedLayerId: string | null;
  onSelect: (layerId: string) => void;
}) {
  return (
    <nav aria-label="Creative layers" className="min-w-0">
      <div className="mb-3 flex items-center justify-between px-1">
        <h2 className="text-sm font-semibold">Layers</h2>
        <span className="text-xs text-[#77746c]">{layers.length}</span>
      </div>
      <ul className="space-y-1" role="listbox" aria-label="Creative layers">
        {[...layers]
          .sort((left, right) => right.zIndex - left.zIndex)
          .map((layer) => (
            <li key={layer.id}>
              <button
                type="button"
                role="option"
                aria-selected={selectedLayerId === layer.id}
                onClick={() => onSelect(layer.id)}
                className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff5c35] ${
                  selectedLayerId === layer.id
                    ? "bg-[#fff0eb] text-[#9f351e]"
                    : "text-[#4e4b45] hover:bg-[#f4f2ed]"
                }`}
              >
                <span
                  className={`grid size-8 shrink-0 place-items-center rounded-lg border text-[10px] font-bold ${
                    selectedLayerId === layer.id
                      ? "border-[#ffc2b2] bg-white"
                      : "border-[#e4e1d9] bg-[#faf9f6]"
                  }`}
                  aria-hidden="true"
                >
                  {layer.semanticRole.slice(0, 2)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">
                    {layer.name}
                  </span>
                  <span className="block text-[11px] uppercase tracking-[.08em] text-[#89867e]">
                    {layer.semanticRole.replaceAll("_", " ")}
                  </span>
                </span>
                <span className="flex items-center gap-1 text-[#85827a]">
                  {layer.visible ? (
                    <Eye size={14} aria-label="Visible" />
                  ) : (
                    <EyeOff size={14} aria-label="Hidden" />
                  )}
                  {layer.locked ? <Lock size={13} aria-label="Locked" /> : null}
                  {layer.constraints.required ? (
                    <ShieldCheck size={14} aria-label="Required" />
                  ) : null}
                </span>
              </button>
            </li>
          ))}
      </ul>
    </nav>
  );
}
