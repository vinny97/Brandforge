"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Save,
  Wand2,
} from "lucide-react";

import { useQuickCreate } from "@/components/quick-create/quick-create-provider";
import { buildTikTokSlideHtml } from "@/lib/creatives/tiktok-slideshow/html-slide-templates";
import {
  TIKTOK_SLIDESHOW_TEMPLATES,
  TIKTOK_SLIDESHOW_VISUAL_STYLE_OPTIONS,
  getTikTokSlideshowTemplate,
  type TikTokSlideshowTemplate,
} from "@/lib/creatives/tiktok-slideshow/templates";
import type {
  TikTokSlideRole,
  TikTokSlideshowVisualMode,
} from "@/lib/creatives/tiktok-slideshow/types";

type EditorTone =
  | "ranting"
  | "quick_thought"
  | "storytime"
  | "advice"
  | "not_sure";

type EditableSlide = {
  id: string;
  role: TikTokSlideRole;
  kicker: string;
  headline: string;
  supportingCopy: string;
  callToAction: string;
  textPosition: "top" | "middle" | "bottom";
};

const TONE_OPTIONS: Array<{
  id: EditorTone;
  label: string;
  promptHint: string;
}> = [
  {
    id: "ranting",
    label: "Ranting",
    promptHint: "Unfiltered, relatable mini-rant that feels like a real person talking",
  },
  {
    id: "quick_thought",
    label: "Quick Thought",
    promptHint: "Short, punchy realization people screenshot and send to a friend",
  },
  {
    id: "storytime",
    label: "Storytime",
    promptHint: "Casual first-person mini story with a payoff on the final slide",
  },
  {
    id: "advice",
    label: "Advice",
    promptHint: "Helpful, save-worthy tips written in plain everyday language",
  },
  {
    id: "not_sure",
    label: "Not sure",
    promptHint: "Natural, creator-style tone that fits the format automatically",
  },
];

const SLIDE_COUNT_OPTIONS = [3, 5, 7] as const;

const ACCENT_SWATCHES = [
  { label: "Vermilion", hex: "#EA5837" },
  { label: "Ink", hex: "#18181B" },
  { label: "Emerald", hex: "#0F766E" },
  { label: "Cobalt", hex: "#2563EB" },
  { label: "Amber", hex: "#D97706" },
] as const;

function buildStarterSlides(
  template: TikTokSlideshowTemplate,
  brandName: string,
  mentionBusiness: boolean,
  slideCount: number,
  tone: EditorTone,
): EditableSlide[] {
  const effectiveBrand = mentionBusiness ? brandName : "this";
  const toneObjectiveMap: Record<EditorTone, string> = {
    ranting: mentionBusiness
      ? `honest take on why people switch to ${brandName}`
      : "honest take on an everyday frustration everyone relates to",
    quick_thought: mentionBusiness
      ? `quick realization about ${brandName}`
      : "quick realization that makes daily life easier",
    storytime: mentionBusiness
      ? `real story of discovering ${brandName}`
      : "real story of the small change that made a huge difference",
    advice: mentionBusiness
      ? `practical tips for getting more out of ${brandName}`
      : "practical tips worth saving for later",
    not_sure: mentionBusiness
      ? `why people keep recommending ${brandName}`
      : "simple insight people actually save and share",
  };

  const objective = toneObjectiveMap[tone];
  const hook = template.hookFormula
    .replaceAll("[topic]", objective)
    .replaceAll("[brand]", effectiveBrand);

  const beats = template.beats;
  const selectedBeats = Array.from({ length: slideCount }, (_, idx) => {
    if (idx === 0) return beats[0];
    if (idx === slideCount - 1) return beats[beats.length - 1];
    const middleBeats = beats.slice(1, Math.max(2, beats.length - 1));
    return middleBeats[(idx - 1) % middleBeats.length] ?? beats[idx % beats.length];
  });

  return selectedBeats.map((beat, idx) => {
    const fallback = beat.buildFallbackCopy({
      brandName: effectiveBrand,
      objective,
      hook,
      supportingCopy: null,
      callToAction: mentionBusiness ? `Try ${brandName}` : "Save this for later",
      stepNumber: idx + 1,
      totalSlides: slideCount,
    });

    return {
      id: `slide-${idx + 1}`,
      role: beat.role,
      kicker: beat.kicker || `0${idx + 1}`,
      headline: fallback.message,
      supportingCopy: fallback.supportingCopy ?? "",
      callToAction:
        idx === slideCount - 1
          ? mentionBusiness
            ? `Try ${brandName}`
            : "Save for later"
          : "",
      textPosition: beat.textPosition,
    };
  });
}

export function StudioTemplateEditor({
  workspaceId,
  brandName,
  brandPrimaryColor,
  brandAccentColor,
  templateId,
}: {
  workspaceId: string;
  brandName: string;
  brandPrimaryColor?: string | null;
  brandAccentColor?: string | null;
  templateId: string;
}) {
  const { openQuickCreate } = useQuickCreate();
  const template =
    getTikTokSlideshowTemplate(templateId) ?? TIKTOK_SLIDESHOW_TEMPLATES[0];

  const [mentionBusiness, setMentionBusiness] = useState(true);
  const [visualMode, setVisualMode] = useState<TikTokSlideshowVisualMode>(
    template.defaultVisualMode,
  );
  const [slideCount, setSlideCount] = useState<number>(
    SLIDE_COUNT_OPTIONS.includes(template.defaultSlideCount as 3 | 5 | 7)
      ? template.defaultSlideCount
      : 5,
  );
  const [tone, setTone] = useState<EditorTone>("quick_thought");
  const [platform, setPlatform] = useState<"TIKTOK" | "INSTAGRAM">("TIKTOK");
  const [accentColor, setAccentColor] = useState<string>(
    brandAccentColor && /^#[0-9a-fA-F]{6}$/.test(brandAccentColor)
      ? brandAccentColor
      : "#EA5837",
  );
  const [prompt, setPrompt] = useState("");
  const [slides, setSlides] = useState<EditableSlide[]>(() =>
    buildStarterSlides(
      template,
      brandName,
      true,
      SLIDE_COUNT_OPTIONS.includes(template.defaultSlideCount as 3 | 5 | 7)
        ? template.defaultSlideCount
        : 5,
      "quick_thought",
    ),
  );
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [hasCustomEdits, setHasCustomEdits] = useState(false);

  const safeSlideIndex = Math.min(activeSlideIndex, Math.max(0, slides.length - 1));
  const activeSlide = slides[safeSlideIndex] ?? slides[0];

  function regenerateStarterSlides(next: {
    mention?: boolean;
    count?: number;
    nextTone?: EditorTone;
    force?: boolean;
  }) {
    const nextMention = next.mention ?? mentionBusiness;
    const nextCount = next.count ?? slideCount;
    const nextTone = next.nextTone ?? tone;

    if (!hasCustomEdits || next.force) {
      const rebuilt = buildStarterSlides(
        template,
        brandName,
        nextMention,
        nextCount,
        nextTone,
      );
      setSlides(rebuilt);
      setActiveSlideIndex((curr) => Math.min(curr, rebuilt.length - 1));
      if (next.force) setHasCustomEdits(false);
    } else if (next.count && next.count !== slides.length) {
      // Preserve user edits where possible while resizing slide count
      const fresh = buildStarterSlides(
        template,
        brandName,
        nextMention,
        nextCount,
        nextTone,
      );
      const merged = fresh.map((item, idx) => slides[idx] ?? item);
      setSlides(merged);
      setActiveSlideIndex((curr) => Math.min(curr, merged.length - 1));
    }
  }

  function updateActiveSlide(patch: Partial<EditableSlide>) {
    setHasCustomEdits(true);
    setSlides((prev) =>
      prev.map((slide, idx) =>
        idx === safeSlideIndex ? { ...slide, ...patch } : slide,
      ),
    );
  }

  const previewHtml = useMemo(() => {
    if (!activeSlide) return "";
    return buildTikTokSlideHtml({
      visualMode,
      role: activeSlide.role,
      slideNumber: safeSlideIndex + 1,
      totalSlides: slides.length,
      kicker: activeSlide.kicker,
      headline: activeSlide.headline || template.previewHeadline,
      supportingCopy: activeSlide.supportingCopy,
      callToAction: activeSlide.callToAction,
      textPosition: activeSlide.textPosition,
      brandName: mentionBusiness ? brandName : "Daily Notes",
      colors: {
        primary:
          brandPrimaryColor && /^#[0-9a-fA-F]{6}$/.test(brandPrimaryColor)
            ? brandPrimaryColor
            : "#18181B",
        accent: accentColor,
        dark: "#141318",
        light: "#FAF9F7",
      },
    });
  }, [
    activeSlide,
    visualMode,
    safeSlideIndex,
    slides.length,
    template.previewHeadline,
    mentionBusiness,
    brandName,
    brandPrimaryColor,
    accentColor,
  ]);

  function launchGeneration(intent: "save" | "schedule") {
    const toneMeta =
      TONE_OPTIONS.find((item) => item.id === tone) ?? TONE_OPTIONS[1];
    const slideSummary = slides
      .map(
        (slide, idx) =>
          `Slide ${idx + 1}: ${slide.headline}${slide.supportingCopy ? ` (${slide.supportingCopy})` : ""}`,
      )
      .join(" | ");

    const composedPrompt = [
      prompt.trim()
        ? prompt.trim()
        : `Create a ${slideCount}-slide ${template.name} post`,
      `Style tone: ${toneMeta.label} (${toneMeta.promptHint}).`,
      mentionBusiness
        ? `Naturally mention ${brandName}.`
        : "Keep it organic and unbranded without directly naming the business.",
      hasCustomEdits ? `Use these edited slide beats: ${slideSummary}` : "",
    ]
      .filter(Boolean)
      .join(" ");

    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const suggestedDate =
      intent === "schedule" ? tomorrow.toISOString().slice(0, 10) : undefined;

    openQuickCreate({
      workspaceId,
      source: "STUDIO",
      platform,
      initialFormat: "SLIDESHOW",
      initialSlideshowTemplateId: template.id,
      initialSlideshowVisualMode: visualMode,
      initialPrompt: composedPrompt.slice(0, 1200),
      suggestedDate,
    });
  }

  return (
    <div className="mx-auto max-w-6xl pb-10 text-[#18181B]">
      {/* Top breadcrumb bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-900/[0.08] pb-4">
        <div className="flex items-center gap-3">
          <Link
            href="/app/studio"
            className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-[rgba(24,24,27,0.09)] bg-white px-3 text-xs font-semibold text-[#52525B] transition hover:border-[rgba(24,24,27,0.2)] hover:text-[#18181B]"
          >
            <ArrowLeft size={14} />
            Back to Studio
          </Link>
          <div>
            <h1 className="text-xl font-semibold tracking-[-0.025em] text-[#18181B] sm:text-2xl">
              {template.name}
            </h1>
            <p className="text-xs text-[#71717A]">{template.tagline}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              regenerateStarterSlides({
                force: true,
              })
            }
            className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-[rgba(24,24,27,0.09)] bg-white px-3 text-xs font-medium text-[#52525B] transition hover:border-[rgba(24,24,27,0.2)] hover:text-[#18181B]"
          >
            <RotateCcw size={13} />
            Reset copy
          </button>
        </div>
      </div>

      {/* Split-screen Editor */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left column: Simple, beginner-friendly control cards */}
        <div className="space-y-4 lg:col-span-5">
          {/* Mention your business */}
          <section className="rounded-[14px] border border-[rgba(24,24,27,0.09)] bg-white p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#71717A]">
                  Mention your business
                </p>
                <p className="mt-0.5 text-xs text-[#52525B]">
                  Include {brandName} naturally or keep it unbranded.
                </p>
              </div>
              <div className="inline-flex rounded-[10px] border border-[rgba(24,24,27,0.09)] bg-[#FAF9F7] p-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setMentionBusiness(true);
                    regenerateStarterSlides({ mention: true });
                  }}
                  className={`rounded-[8px] px-3.5 py-1.5 text-xs font-semibold transition ${
                    mentionBusiness
                      ? "bg-[#18181B] text-white"
                      : "text-[#52525B] hover:text-[#18181B]"
                  }`}
                >
                  Yes
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMentionBusiness(false);
                    regenerateStarterSlides({ mention: false });
                  }}
                  className={`rounded-[8px] px-3.5 py-1.5 text-xs font-semibold transition ${
                    !mentionBusiness
                      ? "bg-[#18181B] text-white"
                      : "text-[#52525B] hover:text-[#18181B]"
                  }`}
                >
                  No
                </button>
              </div>
            </div>
          </section>

          {/* Visual Look & Platform */}
          <section className="rounded-[14px] border border-[rgba(24,24,27,0.09)] bg-white p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="studio-visual-style"
                className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#71717A]"
              >
                Visual look
              </label>
              <div className="inline-flex rounded-[8px] border border-[rgba(24,24,27,0.09)] bg-[#FAF9F7] p-0.5">
                {(["TIKTOK", "INSTAGRAM"] as const).map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setPlatform(item)}
                    className={`rounded-[6px] px-2.5 py-1 text-[11px] font-semibold transition ${
                      platform === item
                        ? "bg-white text-[#18181B] shadow-sm"
                        : "text-[#71717A] hover:text-[#18181B]"
                    }`}
                  >
                    {item === "TIKTOK" ? "TikTok" : "Instagram"}
                  </button>
                ))}
              </div>
            </div>

            <select
              id="studio-visual-style"
              value={visualMode}
              onChange={(event) =>
                setVisualMode(event.target.value as TikTokSlideshowVisualMode)
              }
              className="h-10 w-full rounded-[10px] border border-[rgba(24,24,27,0.12)] bg-[#FAF9F7] px-3 text-sm font-medium text-[#18181B] outline-none focus:border-[#EA5837] focus:bg-white"
            >
              {TIKTOK_SLIDESHOW_VISUAL_STYLE_OPTIONS.map((style) => (
                <option key={style.id} value={style.id}>
                  {style.label} — {style.detail}
                </option>
              ))}
            </select>

            <div className="flex items-center justify-between pt-1">
              <span className="text-[11px] font-medium text-[#71717A]">
                Accent highlight
              </span>
              <div className="flex items-center gap-1.5">
                {ACCENT_SWATCHES.map((swatch) => {
                  const selected = accentColor.toLowerCase() === swatch.hex.toLowerCase();
                  return (
                    <button
                      key={swatch.hex}
                      type="button"
                      title={swatch.label}
                      aria-label={`Accent color ${swatch.label}`}
                      onClick={() => setAccentColor(swatch.hex)}
                      style={{ backgroundColor: swatch.hex }}
                      className={`size-5 rounded-full transition ${
                        selected
                          ? "ring-2 ring-[#18181B] ring-offset-2"
                          : "opacity-80 hover:opacity-100"
                      }`}
                    />
                  );
                })}
              </div>
            </div>
          </section>

          {/* Slide count (Length) */}
          <section className="rounded-[14px] border border-[rgba(24,24,27,0.09)] bg-white p-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#71717A]">
              Length
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {SLIDE_COUNT_OPTIONS.map((count) => {
                const active = slideCount === count;
                return (
                  <button
                    key={count}
                    type="button"
                    onClick={() => {
                      setSlideCount(count);
                      regenerateStarterSlides({ count });
                    }}
                    className={`rounded-[10px] border px-3.5 py-2 text-xs font-semibold transition ${
                      active
                        ? "border-[#18181B] bg-[#18181B] text-white"
                        : "border-[rgba(24,24,27,0.1)] bg-[#FAF9F7] text-[#52525B] hover:border-[rgba(24,24,27,0.25)] hover:text-[#18181B]"
                    }`}
                  >
                    {count} slides
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-xs text-[#71717A]">
              5 slides is the sweet spot for swipes and saves on TikTok.
            </p>
          </section>

          {/* Tone / Style */}
          <section className="rounded-[14px] border border-[rgba(24,24,27,0.09)] bg-white p-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#71717A]">
              Style
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {TONE_OPTIONS.map((option) => {
                const active = tone === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => {
                      setTone(option.id);
                      regenerateStarterSlides({ nextTone: option.id });
                    }}
                    className={`rounded-[10px] border px-3 py-1.5 text-xs font-semibold transition ${
                      active
                        ? "border-[#18181B] bg-[#18181B] text-white"
                        : "border-[rgba(24,24,27,0.1)] bg-[#FAF9F7] text-[#52525B] hover:border-[rgba(24,24,27,0.25)] hover:text-[#18181B]"
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Prompt (optional) */}
          <section className="rounded-[14px] border border-[rgba(24,24,27,0.09)] bg-white p-4">
            <div className="flex items-center gap-1.5">
              <label
                htmlFor="studio-editor-prompt"
                className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#71717A]"
              >
                Prompt
              </label>
              <span className="text-[11px] text-[#A1A1AA]">(optional)</span>
            </div>
            <textarea
              id="studio-editor-prompt"
              rows={3}
              value={prompt}
              onChange={(event) => setPrompt(event.target.value.slice(0, 500))}
              placeholder={`What should the text on screen be about for ${brandName}?`}
              className="mt-2 w-full resize-none rounded-[10px] border border-[rgba(24,24,27,0.1)] bg-[#FAF9F7] p-3 text-sm text-[#18181B] outline-none placeholder:text-[#A1A1AA] focus:border-[#EA5837] focus:bg-white"
            />
            <p className="mt-1.5 text-xs text-[#71717A]">
              Leave blank and BrandForge will write every slide for you automatically.
            </p>
          </section>

          {/* Direct Slide Text Editor */}
          <section className="rounded-[14px] border border-[rgba(24,24,27,0.09)] bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#71717A]">
                Edit slide text directly
              </p>
              <span className="text-[11px] font-medium tabular-nums text-[#71717A]">
                Slide {safeSlideIndex + 1} of {slides.length}
              </span>
            </div>

            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {slides.map((slide, idx) => (
                <button
                  key={slide.id}
                  type="button"
                  onClick={() => setActiveSlideIndex(idx)}
                  className={`rounded-[8px] px-2.5 py-1 text-xs font-semibold tabular-nums transition ${
                    idx === safeSlideIndex
                      ? "bg-[#EA5837] text-white"
                      : "bg-[#F3F1EC] text-[#52525B] hover:text-[#18181B]"
                  }`}
                >
                  Slide {idx + 1}
                </button>
              ))}
            </div>

            {activeSlide && (
              <div className="mt-3.5 space-y-3">
                <div>
                  <label
                    htmlFor="slide-headline-input"
                    className="block text-[11px] font-medium text-[#52525B]"
                  >
                    On-screen headline
                  </label>
                  <textarea
                    id="slide-headline-input"
                    rows={2}
                    value={activeSlide.headline}
                    onChange={(event) =>
                      updateActiveSlide({ headline: event.target.value })
                    }
                    className="mt-1 w-full resize-none rounded-[10px] border border-[rgba(24,24,27,0.1)] bg-[#FAF9F7] p-2.5 text-sm text-[#18181B] outline-none focus:border-[#EA5837] focus:bg-white"
                  />
                </div>

                <div>
                  <label
                    htmlFor="slide-support-input"
                    className="block text-[11px] font-medium text-[#52525B]"
                  >
                    Supporting line (optional)
                  </label>
                  <input
                    id="slide-support-input"
                    type="text"
                    value={activeSlide.supportingCopy}
                    onChange={(event) =>
                      updateActiveSlide({ supportingCopy: event.target.value })
                    }
                    placeholder="Add a short follow-up line..."
                    className="mt-1 h-9 w-full rounded-[10px] border border-[rgba(24,24,27,0.1)] bg-[#FAF9F7] px-3 text-sm text-[#18181B] outline-none placeholder:text-[#A1A1AA] focus:border-[#EA5837] focus:bg-white"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="slide-kicker-input"
                      className="block text-[11px] font-medium text-[#52525B]"
                    >
                      Top label
                    </label>
                    <input
                      id="slide-kicker-input"
                      type="text"
                      value={activeSlide.kicker}
                      onChange={(event) =>
                        updateActiveSlide({ kicker: event.target.value })
                      }
                      className="mt-1 h-9 w-full rounded-[10px] border border-[rgba(24,24,27,0.1)] bg-[#FAF9F7] px-3 text-xs text-[#18181B] outline-none focus:border-[#EA5837] focus:bg-white"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="slide-cta-input"
                      className="block text-[11px] font-medium text-[#52525B]"
                    >
                      Button / CTA (last slide)
                    </label>
                    <input
                      id="slide-cta-input"
                      type="text"
                      value={activeSlide.callToAction}
                      onChange={(event) =>
                        updateActiveSlide({ callToAction: event.target.value })
                      }
                      placeholder="Try it free"
                      className="mt-1 h-9 w-full rounded-[10px] border border-[rgba(24,24,27,0.1)] bg-[#FAF9F7] px-3 text-xs text-[#18181B] outline-none placeholder:text-[#A1A1AA] focus:border-[#EA5837] focus:bg-white"
                    />
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Right column: Sticky studio canvas with live 9:16 preview */}
        <div className="lg:col-span-7">
          <div className="sticky top-6 flex min-h-[640px] flex-col rounded-[16px] border border-[rgba(24,24,27,0.09)] bg-[#F3F1EC] p-4 sm:p-5">
            {/* Preview top bar */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-[8px] border border-[rgba(24,24,27,0.09)] bg-white px-2.5 py-1 text-xs font-semibold text-[#18181B]">
                <span className="size-1.5 rounded-full bg-[#EA5837]" />
                Live preview
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => launchGeneration("save")}
                  className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-[rgba(24,24,27,0.12)] bg-white px-3.5 text-xs font-semibold text-[#18181B] transition hover:border-[rgba(24,24,27,0.25)]"
                >
                  <Save size={13} />
                  Generate &amp; Save
                </button>
                <button
                  type="button"
                  onClick={() => launchGeneration("schedule")}
                  className="inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-[#EA5837] px-3.5 text-xs font-semibold text-white transition hover:bg-[#D44828]"
                >
                  <CalendarClock size={13} />
                  Schedule
                </button>
              </div>
            </div>

            {/* Centered 9:16 crisp scaled HTML/CSS stage */}
            <div className="flex flex-1 flex-col items-center justify-center py-6">
              <div className="flex items-center gap-3 sm:gap-5">
                <button
                  type="button"
                  aria-label="Previous slide"
                  disabled={safeSlideIndex === 0}
                  onClick={() =>
                    setActiveSlideIndex((curr) => Math.max(0, curr - 1))
                  }
                  className="grid size-9 shrink-0 place-items-center rounded-full border border-[rgba(24,24,27,0.12)] bg-white text-[#18181B] shadow-sm transition hover:border-[rgba(24,24,27,0.3)] disabled:opacity-35"
                >
                  <ChevronLeft size={16} />
                </button>

                {/* Scaled 1080x1920 -> 288x512 (scale 0.266667) */}
                <div className="relative h-[512px] w-[288px] overflow-hidden rounded-[22px] border border-[rgba(24,24,27,0.14)] bg-[#141318] shadow-[0_24px_60px_rgba(24,24,27,0.18)]">
                  <iframe
                    title={`${template.name} slide ${safeSlideIndex + 1} preview`}
                    srcDoc={previewHtml}
                    sandbox=""
                    className="pointer-events-none origin-top-left border-0"
                    style={{
                      width: "1080px",
                      height: "1920px",
                      transform: "scale(0.266667)",
                    }}
                  />
                  <span className="pointer-events-none absolute bottom-3 left-3 rounded-md bg-black/65 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm">
                    Slide {safeSlideIndex + 1} / {slides.length}
                  </span>
                </div>

                <button
                  type="button"
                  aria-label="Next slide"
                  disabled={safeSlideIndex >= slides.length - 1}
                  onClick={() =>
                    setActiveSlideIndex((curr) =>
                      Math.min(slides.length - 1, curr + 1),
                    )
                  }
                  className="grid size-9 shrink-0 place-items-center rounded-full border border-[rgba(24,24,27,0.12)] bg-white text-[#18181B] shadow-sm transition hover:border-[rgba(24,24,27,0.3)] disabled:opacity-35"
                >
                  <ChevronRight size={16} />
                </button>
              </div>

              {/* Slide dots */}
              <div className="mt-4 flex items-center gap-1.5">
                {slides.map((slide, idx) => (
                  <button
                    key={slide.id}
                    type="button"
                    aria-label={`View slide ${idx + 1}`}
                    onClick={() => setActiveSlideIndex(idx)}
                    className={`h-2 rounded-full transition-all ${
                      idx === safeSlideIndex
                        ? "w-6 bg-[#EA5837]"
                        : "w-2 bg-[#18181B]/20 hover:bg-[#18181B]/40"
                    }`}
                  />
                ))}
              </div>

              <p className="mt-3 max-w-md text-center text-xs leading-5 text-[#71717A]">
                A live 9:16 preview of <strong className="font-medium text-[#18181B]">{template.name}</strong>.
                Edit any option on the left — or click{" "}
                <strong className="font-medium text-[#18181B]">Generate &amp; Save</strong>{" "}
                to render crisp 1080×1920 slides ready for {platform === "TIKTOK" ? "TikTok" : "Instagram"}.
              </p>

              <button
                type="button"
                onClick={() => launchGeneration("save")}
                className="mt-4 inline-flex h-10 items-center gap-2 rounded-[10px] bg-[#18181B] px-5 text-xs font-semibold text-white transition hover:bg-[#EA5837]"
              >
                <Wand2 size={14} />
                Generate full {slideCount}-slide post
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
