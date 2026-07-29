import { Bot, Lock, ShieldCheck } from "lucide-react";

import type { EditableCreativeLayerV1 } from "@/lib/creative-editor/contracts";

export function EditorSidebar({
  layer,
}: {
  layer: EditableCreativeLayerV1 | null;
}) {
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
            <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
              <div>
                <dt className="text-[#8a867d]">Position</dt>
                <dd className="mt-1 font-medium">
                  {Math.round(layer.geometry.x)}, {Math.round(layer.geometry.y)}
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
            {layer.type === "TEXT" ? (
              <p className="mt-4 rounded-xl bg-white p-3 text-sm leading-5 text-[#4f4c46]">
                {layer.text.value}
              </p>
            ) : null}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-[#dcd9d1] p-5 text-sm leading-6 text-[#77746d]">
            Select a layer on the canvas or in the layer list to inspect it.
          </div>
        )}
      </section>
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
