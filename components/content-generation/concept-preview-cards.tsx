"use client";

import { CheckCircle2, ImageIcon, Sparkles } from "lucide-react";

import { Card } from "@/components/ui/card";
import { customerLabelForMediaStrategy } from "@/lib/content-generation/media-policy";
import type { ConceptCostClass, MediaStrategy } from "@/lib/content-generation/types";

export type ConceptPreviewCardModel = {
  id: string;
  conceptType?: string;
  title: string;
  hook: string;
  angle: string;
  summary: string;
  mediaStrategy: MediaStrategy | string;
  estimatedCostClass?: ConceptCostClass | string;
  fitReasons?: string[];
  recommended?: boolean;
  requiresAiGeneration?: boolean;
  visualDirection?: string;
  templateFamily?: string;
  assignedAssetIds?: string[];
};

function costLabel(value?: string) {
  if (value === "HIGH") return "Higher-cost visual";
  if (value === "MEDIUM") return "Standard cost";
  return "Low cost";
}

export function ConceptPreviewCards({
  concepts,
  selectedConceptId,
  onSelect,
  disabled,
}: {
  concepts: ConceptPreviewCardModel[];
  selectedConceptId?: string | null;
  onSelect: (conceptId: string) => void;
  disabled?: boolean;
}) {
  if (!concepts.length) return null;
  return (
    <div className="grid gap-3">
      <div>
        <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#8b5a9f]">
          Creative directions
        </p>
        <p className="mt-1 text-sm text-[#6c6962]">
          Compare concepts first. Only the selected direction is fully rendered.
        </p>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        {concepts.map((concept) => {
          const selected = selectedConceptId
            ? concept.id === selectedConceptId
            : Boolean(concept.recommended);
          return (
            <Card
              key={concept.id}
              className={`flex flex-col p-4 ${
                selected
                  ? "border-[#c9a4df] ring-2 ring-[#eadcff]"
                  : "border-[#ebe6ea]"
              }`}
            >
              <div className="flex flex-wrap items-center gap-1.5">
                {selected && (
                  <span className="rounded-full bg-[#edf7f0] px-2 py-0.5 text-[10px] font-bold text-[#2f7046]">
                    Recommended
                  </span>
                )}
                <span className="rounded-full bg-[#f0ecf5] px-2 py-0.5 text-[10px] font-bold text-[#75479a]">
                  {customerLabelForMediaStrategy(
                    concept.mediaStrategy as MediaStrategy,
                  )}
                </span>
                {concept.requiresAiGeneration && (
                  <span className="rounded-full bg-[#fff0eb] px-2 py-0.5 text-[10px] font-bold text-[#9d402a]">
                    AI media optional
                  </span>
                )}
              </div>
              <h3 className="mt-3 text-sm font-semibold tracking-[-.02em]">
                {concept.hook}
              </h3>
              <p className="mt-2 text-xs leading-5 text-[#6c6962]">
                {concept.summary}
              </p>
              {concept.visualDirection && (
                <p className="mt-2 flex items-start gap-1.5 text-[11px] leading-5 text-[#777382]">
                  <ImageIcon size={12} className="mt-0.5 shrink-0" />
                  {concept.visualDirection}
                </p>
              )}
              {!!concept.fitReasons?.length && (
                <ul className="mt-3 space-y-1">
                  {concept.fitReasons.slice(0, 3).map((reason) => (
                    <li
                      key={reason}
                      className="text-[11px] leading-5 text-[#625f58]"
                    >
                      ✓ {reason}
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-auto flex items-center justify-between gap-2 pt-4">
                <span className="text-[10px] font-bold uppercase tracking-[.08em] text-[#8a8490]">
                  {costLabel(concept.estimatedCostClass)}
                </span>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onSelect(concept.id)}
                  className="inline-flex h-8 items-center gap-1 rounded-full bg-[#201f29] px-3 text-[11px] font-semibold text-white disabled:opacity-50"
                >
                  {selected ? (
                    <>
                      <CheckCircle2 size={13} /> Selected
                    </>
                  ) : (
                    <>
                      <Sparkles size={13} /> Select
                    </>
                  )}
                </button>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
