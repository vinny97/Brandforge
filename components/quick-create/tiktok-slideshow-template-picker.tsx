"use client";

import { useState } from "react";
import { Check, Layers, SlidersHorizontal, WandSparkles } from "lucide-react";

import {
  TIKTOK_SLIDESHOW_TEMPLATES,
  TIKTOK_SLIDESHOW_VISUAL_STYLE_OPTIONS,
  type TikTokSlideshowTemplateCategory,
} from "@/lib/creatives/tiktok-slideshow/templates";
import type { TikTokSlideshowVisualMode } from "@/lib/creatives/tiktok-slideshow/types";

const categoryFilters: Array<{
  id: "all" | TikTokSlideshowTemplateCategory;
  label: string;
}> = [
  { id: "all", label: "All" },
  { id: "listicle", label: "Listicle" },
  { id: "viral_hook", label: "Viral Hook" },
  { id: "storytelling", label: "POV / Story" },
  { id: "comparison", label: "Before / Myth" },
  { id: "product_demo", label: "Product Demo" },
  { id: "social_proof", label: "Proof" },
];

export function TikTokSlideshowTemplatePicker({
  selectedTemplateId,
  selectedVisualMode,
  onSelectTemplate,
  onSelectVisualMode,
}: {
  selectedTemplateId?: string;
  selectedVisualMode?: TikTokSlideshowVisualMode;
  onSelectTemplate: (templateId?: string) => void;
  onSelectVisualMode: (visualMode?: TikTokSlideshowVisualMode) => void;
}) {
  const [activeCategory, setActiveCategory] = useState<
    "all" | TikTokSlideshowTemplateCategory
  >("all");

  const visibleTemplates =
    activeCategory === "all"
      ? TIKTOK_SLIDESHOW_TEMPLATES
      : TIKTOK_SLIDESHOW_TEMPLATES.filter(
          (template) => template.category === activeCategory,
        );

  const selectedTemplate = TIKTOK_SLIDESHOW_TEMPLATES.find(
    (template) => template.id === selectedTemplateId,
  );
  const effectiveVisualMode =
    selectedVisualMode ?? selectedTemplate?.defaultVisualMode ?? "native_tiktok";

  return (
    <section
      className="space-y-3"
      aria-labelledby="tiktok-slideshow-templates-heading"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5">
            <Layers size={15} className="text-[#EA5837]" />
            <h2
              id="tiktok-slideshow-templates-heading"
              className="text-sm font-semibold text-[#18181B]"
            >
              Slideshow template
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-[#71717A]">
            Pick a proven swipeable format or let BrandForge match your prompt.
          </p>
        </div>
        <span className="rounded-lg border border-[rgba(24,24,27,0.09)] bg-[#F3F1EC] px-2.5 py-1 text-[11px] font-medium tabular-nums text-[#52525B]">
          {selectedTemplate
            ? `${selectedTemplate.name} · ${selectedTemplate.defaultSlideCount} slides`
            : "Auto · Best fit"}
        </span>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {categoryFilters.map((filter) => {
          const active = activeCategory === filter.id;
          return (
            <button
              key={filter.id}
              type="button"
              onClick={() => setActiveCategory(filter.id)}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                active
                  ? "bg-[#18181B] text-white"
                  : "border border-[rgba(24,24,27,0.09)] bg-white text-[#52525B] hover:border-[rgba(24,24,27,0.18)] hover:text-[#18181B]"
              }`}
            >
              {filter.label}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {activeCategory === "all" && (
          <button
            type="button"
            aria-pressed={!selectedTemplateId}
            onClick={() => onSelectTemplate(undefined)}
            className={`group relative flex flex-col justify-between rounded-xl border p-3 text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EA5837] ${
              !selectedTemplateId
                ? "border-[#18181B] bg-[#18181B] text-white"
                : "border-[rgba(24,24,27,0.09)] bg-white text-[#18181B] hover:border-[rgba(24,24,27,0.2)]"
            }`}
          >
            <div className="flex items-center justify-between gap-1">
              <span
                className={`grid size-7 place-items-center rounded-lg ${
                  !selectedTemplateId
                    ? "bg-white/15 text-[#FFF3EF]"
                    : "bg-[#FFF3EF] text-[#EA5837]"
                }`}
              >
                <WandSparkles size={14} />
              </span>
              {!selectedTemplateId && (
                <span className="grid size-5 place-items-center rounded-full bg-[#EA5837] text-white">
                  <Check size={12} />
                </span>
              )}
            </div>
            <div className="mt-3">
              <p className="text-xs font-semibold">Auto (Best fit)</p>
              <p
                className={`mt-1 text-[11px] leading-4 ${
                  !selectedTemplateId ? "text-white/70" : "text-[#71717A]"
                }`}
              >
                Matches your prompt to the strongest viral structure.
              </p>
            </div>
          </button>
        )}

        {visibleTemplates.map((template) => {
          const selected = selectedTemplateId === template.id;
          const isLightCard =
            template.previewBg.toLowerCase().startsWith("#f");
          return (
            <button
              key={template.id}
              type="button"
              aria-pressed={selected}
              onClick={() => onSelectTemplate(template.id)}
              className={`group relative flex flex-col overflow-hidden rounded-xl border text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EA5837] ${
                selected
                  ? "border-[#EA5837] ring-1 ring-[#EA5837]"
                  : "border-[rgba(24,24,27,0.09)] bg-white hover:border-[rgba(24,24,27,0.22)]"
              }`}
            >
              <div
                className="relative flex h-20 flex-col justify-between p-2.5"
                style={{ backgroundColor: template.previewBg }}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className="rounded-md px-1.5 py-0.5 text-[9px] font-semibold tracking-wide text-white"
                    style={{ backgroundColor: template.previewAccent }}
                  >
                    {template.previewBadge}
                  </span>
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[9px] font-medium tabular-nums ${
                      isLightCard
                        ? "bg-black/10 text-[#18181B]"
                        : "bg-white/15 text-white/85"
                    }`}
                  >
                    {template.defaultSlideCount} slides
                  </span>
                </div>
                <p
                  className={`line-clamp-2 text-[11px] font-semibold leading-3.5 ${
                    isLightCard ? "text-[#18181B]" : "text-white"
                  }`}
                >
                  {template.previewHeadline}
                </p>
                {selected && (
                  <span className="absolute right-2 top-2 grid size-5 place-items-center rounded-full bg-[#EA5837] text-white shadow-sm">
                    <Check size={11} />
                  </span>
                )}
              </div>
              <div
                className={`flex flex-1 flex-col justify-between p-2.5 ${
                  selected
                    ? "bg-[#18181B] text-white"
                    : "bg-white text-[#18181B]"
                }`}
              >
                <div>
                  <p className="text-xs font-semibold">{template.name}</p>
                  <p
                    className={`mt-0.5 line-clamp-2 text-[11px] leading-4 ${
                      selected ? "text-white/70" : "text-[#71717A]"
                    }`}
                  >
                    {template.tagline}
                  </p>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      <div className="pt-1">
        <div className="flex items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-xs font-medium text-[#52525B]">
            <SlidersHorizontal size={13} className="text-[#71717A]" />
            Visual style
          </p>
          {selectedVisualMode && (
            <button
              type="button"
              onClick={() => onSelectVisualMode(undefined)}
              className="text-xs font-medium text-[#EA5837] hover:underline"
            >
              Reset to default
            </button>
          )}
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {TIKTOK_SLIDESHOW_VISUAL_STYLE_OPTIONS.map((style) => {
            const active = effectiveVisualMode === style.id;
            return (
              <button
                key={style.id}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectVisualMode(style.id)}
                className={`rounded-lg border px-2.5 py-2 text-left transition ${
                  active
                    ? "border-[#18181B] bg-[#18181B] text-white"
                    : "border-[rgba(24,24,27,0.09)] bg-white text-[#18181B] hover:border-[rgba(24,24,27,0.2)]"
                }`}
              >
                <span className="block text-xs font-semibold">
                  {style.label}
                </span>
                <span
                  className={`mt-0.5 block line-clamp-2 text-[10px] leading-3.5 ${
                    active ? "text-white/70" : "text-[#71717A]"
                  }`}
                >
                  {style.detail}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
