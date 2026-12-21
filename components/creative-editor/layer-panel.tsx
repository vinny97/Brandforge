"use client";

import {
  Eye,
  EyeSlash,
  Image as ImageIcon,
  Lock,
  Shapes,
  ShieldCheck,
  TextT,
} from "@phosphor-icons/react";

import type { EditableCreativeLayerV1 } from "@/lib/creative-editor/contracts";

function formatSemanticRole(role: string) {
  const clean = role.replaceAll("_", " ").toLowerCase();
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

function LayerTypeIcon({
  layer,
  selected,
}: {
  layer: EditableCreativeLayerV1;
  selected: boolean;
}) {
  const weight = selected ? "duotone" : "regular";
  if (layer.type === "TEXT") return <TextT size={16} weight={weight} />;
  if (layer.type === "IMAGE") return <ImageIcon size={16} weight={weight} />;
  return <Shapes size={16} weight={weight} />;
}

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
      <div className="mb-2.5 flex items-center justify-between px-1.5">
        <h2 className="text-xs font-medium text-[#71717A]">Layers</h2>
        <span className="text-xs font-medium text-[#71717A] tabular-nums">
          {layers.length}
        </span>
      </div>
      <ul className="space-y-0.5" role="listbox" aria-label="Creative layers">
        {[...layers]
          .sort((left, right) => right.zIndex - left.zIndex)
          .map((layer) => {
            const selected = selectedLayerId === layer.id;
            return (
              <li key={layer.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => onSelect(layer.id)}
                  className={`flex min-h-11 w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA5837] ${
                    selected
                      ? "bg-[#FFF3EF] text-[#D44828]"
                      : "text-[#18181B] hover:bg-[#F3F1EC]"
                  } ${!layer.visible ? "opacity-55" : ""}`}
                >
                  <span
                    className={`grid size-7 shrink-0 place-items-center rounded-md border transition-colors ${
                      selected
                        ? "border-[#EA5837]/25 bg-white text-[#EA5837]"
                        : "border-[rgba(24,24,27,0.09)] bg-[#FAF9F7] text-[#52525B]"
                    }`}
                    aria-hidden="true"
                  >
                    <LayerTypeIcon layer={layer} selected={selected} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium leading-tight">
                      {layer.name}
                    </span>
                    <span
                      className={`mt-0.5 block truncate text-[11px] leading-tight ${
                        selected ? "text-[#D44828]/80" : "text-[#71717A]"
                      }`}
                    >
                      {formatSemanticRole(layer.semanticRole)}
                    </span>
                  </span>
                  <span
                    className={`flex items-center gap-1 ${
                      selected ? "text-[#D44828]/75" : "text-[#71717A]"
                    }`}
                  >
                    {layer.visible ? (
                      <Eye size={14} weight="regular" aria-label="Visible" />
                    ) : (
                      <EyeSlash
                        size={14}
                        weight="regular"
                        aria-label="Hidden"
                      />
                    )}
                    {layer.locked ? (
                      <Lock size={13} weight="regular" aria-label="Locked" />
                    ) : null}
                    {layer.constraints.required ? (
                      <ShieldCheck
                        size={14}
                        weight="regular"
                        aria-label="Required"
                      />
                    ) : null}
                  </span>
                </button>
              </li>
            );
          })}
      </ul>
    </nav>
  );
}
