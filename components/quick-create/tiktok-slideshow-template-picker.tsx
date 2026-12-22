"use client";

import { useState } from "react";
import { Check, Layers, Sparkles, WandSparkles } from "lucide-react";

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
      className="pb-6"
      aria-labelledby="tiktok-slideshow-templates-heading"
    >
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5">
            <Layers size={14} className="text-[#81529a]" />
            <h2
              id="tiktok-slideshow-templates-heading"
              className="text-sm font-semibold"
            >
              TikTok slideshow template
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-[#817981]">
            Pick a proven swipeable format or let BrandForge choose the best
            match.
          </p>
        </div>
        <span className="rounded-full bg-[#f4eff7] px-2.5 py-1 text-[11px] font-semibold text-[#6b3f84]">
          {selectedTemplate
            ? `${selectedTemplate.name} · ${selectedTemplate.defaultSlideCount} slides`
            : "Auto · Best fit"}
        </span>
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {categoryFilters.map((filter) => {
          const active = activeCategory === filter.id;
          return (
            <button
              key={filter.id}
              type="button"
              onClick={() => setActiveCategory(filter.id)}
              className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                active
                  ? "bg-[#2a242b] text-white"
                  : "bg-[#f3efee] text-[#5e565e] hover:bg-[#e9e3e5]"
              }`}
            >
              {filter.label}
            </button>
          );
        })}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {activeCategory === "all" && (
          <button
            type="button"
            aria-pressed={!selectedTemplateId}
            onClick={() => onSelectTemplate(undefined)}
            className={`group relative flex flex-col justify-between rounded-2xl p-3 text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ff5c35] ${
              !selectedTemplateId
                ? "bg-[#2a242b] text-white shadow-[0_10px_26px_rgba(42,36,43,.18)]"
                : "bg-white text-[#2e282f] ring-1 ring-[#e6dfe3] hover:bg-[#faf7fa]"
            }`}
          >
            <div className="flex items-center justify-between gap-1">
              <span
                className={`grid size-7 place-items-center rounded-lg ${
                  !selectedTemplateId
                    ? "bg-white/15 text-[#f3c9ff]"
                    : "bg-[#f4eff7] text-[#81529a]"
                }`}
              >
                <WandSparkles size={14} />
              </span>
              {!selectedTemplateId && (
                <span className="grid size-5 place-items-center rounded-full bg-[#ff5c35] text-white">
                  <Check size={12} />
                </span>
              )}
            </div>
            <div className="mt-4">
              <p className="text-xs font-semibold">Auto (Best fit)</p>
              <p
                className={`mt-1 text-[11px] leading-4 ${
                  !selectedTemplateId ? "text-white/70" : "text-[#837b83]"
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
              className={`group relative flex flex-col overflow-hidden rounded-2xl text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ff5c35] ${
                selected
                  ? "ring-2 ring-[#ff5c35] shadow-[0_10px_26px_rgba(42,36,43,.16)]"
                  : "bg-white ring-1 ring-[#e6dfe3] hover:ring-[#c9bec5]"
              }`}
            >
              <div
                className="relative flex h-24 flex-col justify-between p-2.5"
                style={{ backgroundColor: template.previewBg }}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className="rounded-full px-2 py-0.5 text-[9px] font-bold tracking-wider text-white"
                    style={{ backgroundColor: template.previewAccent }}
                  >
                    {template.previewBadge}
                  </span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[9px] font-semibold ${
                      isLightCard
                        ? "bg-black/10 text-[#2b272c]"
                        : "bg-white/15 text-white/85"
                    }`}
                  >
                    {template.defaultSlideCount} slides
                  </span>
                </div>
                <p
                  className={`line-clamp-2 text-[11px] font-bold leading-3.5 ${
                    isLightCard ? "text-[#1d1a1f]" : "text-white"
                  }`}
                >
                  {template.previewHeadline}
                </p>
                {selected && (
                  <span className="absolute right-2 top-2 grid size-5 place-items-center rounded-full bg-[#ff5c35] text-white shadow">
                    <Check size={12} />
                  </span>
                )}
              </div>
              <div
                className={`flex flex-1 flex-col justify-between p-2.5 ${
                  selected ? "bg-[#2a242b] text-white" : "bg-white text-[#2e282f]"
                }`}
              >
                <div>
                  <p className="text-xs font-semibold">{template.name}</p>
                  <p
                    className={`mt-0.5 line-clamp-2 text-[10px] leading-3.5 ${
                      selected ? "text-white/70" : "text-[#837b83]"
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

      <div className="mt-4">
        <div className="flex items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-[#453e46]">
            <Sparkles size={13} className="text-[#81529a]" />
            Visual style
          </p>
          {selectedVisualMode && (
            <button
              type="button"
              onClick={() => onSelectVisualMode(undefined)}
              className="text-[11px] font-semibold text-[#75479a] hover:underline"
            >
              Reset to template default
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
                className={`rounded-xl px-3 py-2 text-left transition ${
                  active
                    ? "bg-[#2a242b] text-white ring-1 ring-[#2a242b]"
                    : "bg-white text-[#3d363e] ring-1 ring-[#e6dfe3] hover:bg-[#faf7fa]"
                }`}
              >
                <span className="block text-[11px] font-semibold">
                  {style.label}
                </span>
                <span
                  className={`mt-0.5 block line-clamp-2 text-[10px] leading-3.5 ${
                    active ? "text-white/65" : "text-[#857d85]"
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
