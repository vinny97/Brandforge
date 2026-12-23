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
  Volume2,
  VolumeX,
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
import { buildStaticAdHtml } from "@/lib/studio/static-ad-html";
import type {
  StudioTemplate,
  TikTokTextOverlayStyle,
} from "@/lib/studio/templates";
import { buildVideoOverlayHtml } from "@/lib/studio/video-overlay-html";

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
    promptHint: "Casual first-person mini story with a payoff at the end",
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
const VIDEO_DURATION_OPTIONS = [8, 10, 15, 30] as const;

const OVERLAY_STYLE_OPTIONS: ReadonlyArray<{
  id: TikTokTextOverlayStyle;
  label: string;
}> = [
  { id: "classic_outline", label: "TikTok Outline" },
  { id: "white_box", label: "White Box" },
  { id: "subtitle_pill", label: "Subtitle Pill" },
];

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
    return (
      middleBeats[(idx - 1) % middleBeats.length] ?? beats[idx % beats.length]
    );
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

function starterVideoText(
  template: StudioTemplate,
  brandName: string,
  mentionBusiness: boolean,
): string {
  const effectiveBrand = mentionBusiness ? brandName : "a simpler routine";
  if (template.kind === "VIDEO_OVERLAY" && template.videoOverlay) {
    return template.videoOverlay.sampleOverlayText.replaceAll(
      "{brand}",
      effectiveBrand,
    );
  }
  if (template.kind === "AI_UGC" && template.aiUgc) {
    return template.aiUgc.sampleScript.replaceAll("{brand}", effectiveBrand);
  }
  return template.hookFormula
    .replaceAll("[brand]", effectiveBrand)
    .replaceAll("[topic]", effectiveBrand);
}

export function StudioTemplateEditor({
  workspaceId,
  brandName,
  brandPrimaryColor,
  brandAccentColor,
  template,
}: {
  workspaceId: string;
  brandName: string;
  brandPrimaryColor?: string | null;
  brandAccentColor?: string | null;
  template: StudioTemplate;
}) {
  const { openQuickCreate } = useQuickCreate();
  const slideshowDef = template.slideshow
    ? (getTikTokSlideshowTemplate(template.slideshow.templateId) ??
      TIKTOK_SLIDESHOW_TEMPLATES[0])
    : undefined;

  // Shared controls
  const [creationMode, setCreationMode] = useState<
    "ai_recreate" | "direct_template"
  >(template.kind === "STATIC_AD" ? "ai_recreate" : "direct_template");
  const [mentionBusiness, setMentionBusiness] = useState(true);
  const [tone, setTone] = useState<EditorTone>("quick_thought");
  const [platform, setPlatform] = useState<"TIKTOK" | "INSTAGRAM">(
    template.defaultPlatform,
  );
  const [accentColor, setAccentColor] = useState<string>(
    brandAccentColor && /^#[0-9a-fA-F]{6}$/.test(brandAccentColor)
      ? brandAccentColor
      : template.staticAd?.accentHex ?? "#EA5837",
  );
  const [prompt, setPrompt] = useState("");
  const [hasCustomEdits, setHasCustomEdits] = useState(false);
  const [staticRenderLoading, setStaticRenderLoading] = useState(false);
  const [staticRenderError, setStaticRenderError] = useState<string | null>(null);
  const [staticRenderResult, setStaticRenderResult] = useState<{
    previewDataUrl: string;
    engineUsed: string;
    latencyMs: number;
    libraryUrl: string | null;
  } | null>(null);

  // Slideshow state
  const [visualMode, setVisualMode] = useState<TikTokSlideshowVisualMode>(
    template.slideshow?.defaultVisualMode ?? "tiktok_white_box",
  );
  const [slideCount, setSlideCount] = useState<number>(
    slideshowDef &&
      SLIDE_COUNT_OPTIONS.includes(slideshowDef.defaultSlideCount as 3 | 5 | 7)
      ? slideshowDef.defaultSlideCount
      : 5,
  );
  const [slideAspectRatio, setSlideAspectRatio] = useState<"9:16" | "4:5">(
    "9:16",
  );
  const [slides, setSlides] = useState<EditableSlide[]>(() =>
    slideshowDef
      ? buildStarterSlides(
          slideshowDef,
          brandName,
          true,
          SLIDE_COUNT_OPTIONS.includes(
            slideshowDef.defaultSlideCount as 3 | 5 | 7,
          )
            ? slideshowDef.defaultSlideCount
            : 5,
          "quick_thought",
        )
      : [],
  );
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);

  // Video overlay & AI UGC state
  const sceneOptions =
    template.kind === "VIDEO_OVERLAY"
      ? template.videoOverlay?.sceneOptions ?? []
      : template.aiUgc?.personaOptions ?? [];
  const [selectedSceneId, setSelectedSceneId] = useState<string>(
    sceneOptions[0]?.id ?? "default",
  );
  const [durationSeconds, setDurationSeconds] = useState<8 | 10 | 15 | 30>(
    template.videoOverlay?.defaultDurationSeconds ??
      template.aiUgc?.defaultDurationSeconds ??
      15,
  );
  const [audioMode, setAudioMode] = useState<"ambient" | "muted">(
    template.videoOverlay?.defaultAudioMode ?? "ambient",
  );
  const [overlayStyle, setOverlayStyle] = useState<TikTokTextOverlayStyle>(
    template.videoOverlay?.defaultOverlayStyle ??
      template.aiUgc?.defaultOverlayStyle ??
      "classic_outline",
  );
  const [videoOverlayText, setVideoOverlayText] = useState<string>(() =>
    starterVideoText(template, brandName, true),
  );

  // Static Ad state
  const [staticAspectRatio, setStaticAspectRatio] = useState<"4:5" | "9:16">(
    template.staticAd?.defaultAspectRatio ?? "4:5",
  );
  const [staticBadge, setStaticBadge] = useState(
    template.staticAd?.defaultBadge ?? "FEATURED",
  );
  const [staticHeadline, setStaticHeadline] = useState(
    template.staticAd?.defaultHeadline ?? template.name,
  );
  const [staticSubheadline, setStaticSubheadline] = useState(
    template.staticAd?.defaultSubheadline ?? template.tagline,
  );
  const [staticBullets, setStaticBullets] = useState<string[]>(
    template.staticAd?.defaultBullets ?? [
      "Simple to start",
      "Consistent quality",
      "Built for everyday results",
    ],
  );
  const [staticCta, setStaticCta] = useState(
    (template.staticAd?.defaultCta ?? "Visit {brand}").replaceAll(
      "{brand}",
      brandName,
    ),
  );

  const safeSlideIndex = Math.min(
    activeSlideIndex,
    Math.max(0, slides.length - 1),
  );
  const activeSlide = slides[safeSlideIndex] ?? slides[0];

  function handleMentionChange(nextMention: boolean) {
    setMentionBusiness(nextMention);
    if (template.kind === "SLIDESHOW" && slideshowDef) {
      regenerateStarterSlides({ mention: nextMention });
    } else if (
      (template.kind === "VIDEO_OVERLAY" || template.kind === "AI_UGC") &&
      !hasCustomEdits
    ) {
      setVideoOverlayText(starterVideoText(template, brandName, nextMention));
    } else if (template.kind === "STATIC_AD" && !hasCustomEdits) {
      setStaticCta(
        (template.staticAd?.defaultCta ?? "Visit {brand}").replaceAll(
          "{brand}",
          nextMention ? brandName : "Learn more",
        ),
      );
    }
  }

  function regenerateStarterSlides(next: {
    mention?: boolean;
    count?: number;
    nextTone?: EditorTone;
    force?: boolean;
  }) {
    if (!slideshowDef) return;
    const nextMention = next.mention ?? mentionBusiness;
    const nextCount = next.count ?? slideCount;
    const nextTone = next.nextTone ?? tone;

    if (!hasCustomEdits || next.force) {
      const rebuilt = buildStarterSlides(
        slideshowDef,
        brandName,
        nextMention,
        nextCount,
        nextTone,
      );
      setSlides(rebuilt);
      setActiveSlideIndex((curr) => Math.min(curr, rebuilt.length - 1));
      if (next.force) setHasCustomEdits(false);
    } else if (next.count && next.count !== slides.length) {
      const fresh = buildStarterSlides(
        slideshowDef,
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

  function resetAllCopy() {
    setHasCustomEdits(false);
    setPrompt("");
    if (template.kind === "SLIDESHOW") {
      regenerateStarterSlides({ force: true });
    } else if (template.kind === "VIDEO_OVERLAY" || template.kind === "AI_UGC") {
      setVideoOverlayText(
        starterVideoText(template, brandName, mentionBusiness),
      );
    } else if (template.kind === "STATIC_AD" && template.staticAd) {
      setStaticBadge(template.staticAd.defaultBadge);
      setStaticHeadline(template.staticAd.defaultHeadline);
      setStaticSubheadline(template.staticAd.defaultSubheadline);
      setStaticBullets(template.staticAd.defaultBullets);
      setStaticCta(
        template.staticAd.defaultCta.replaceAll("{brand}", brandName),
      );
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

  const activeScene =
    sceneOptions.find((option) => option.id === selectedSceneId) ??
    sceneOptions[0];

  const isFourByFive =
    (template.kind === "STATIC_AD" && staticAspectRatio === "4:5") ||
    (template.kind === "SLIDESHOW" && slideAspectRatio === "4:5");

  const previewHtml = useMemo(() => {
    const primary =
      brandPrimaryColor && /^#[0-9a-fA-F]{6}$/.test(brandPrimaryColor)
        ? brandPrimaryColor
        : "#18181B";

    if (template.kind === "VIDEO_OVERLAY" && template.videoOverlay) {
      return buildVideoOverlayHtml({
        overlayStyle,
        overlayText: videoOverlayText,
        brandName: mentionBusiness ? brandName : "Daily Notes",
        sceneLabel: activeScene?.label ?? template.shortLabel,
        durationSeconds,
        audioMode,
        palette: template.videoOverlay.previewPalette,
        clipUrl: template.videoOverlay.reusableBrollUrl ?? null,
        posterUrl:
          template.previewMediaUrl ?? "/studio-previews/cutting-fruit.jpg",
        isAiCreator: false,
      });
    }

    if (template.kind === "AI_UGC" && template.aiUgc) {
      return buildVideoOverlayHtml({
        overlayStyle,
        overlayText: videoOverlayText,
        brandName: mentionBusiness ? brandName : "Creator Notes",
        sceneLabel: activeScene?.label ?? "AI Creator",
        durationSeconds,
        audioMode,
        palette: template.aiUgc.previewPalette,
        posterUrl:
          template.previewMediaUrl ?? "/studio-previews/creator-ugc.jpg",
        isAiCreator: true,
      });
    }

    if (template.kind === "STATIC_AD" && template.staticAd) {
      return buildStaticAdHtml({
        layoutKey: template.staticAd.layoutKey,
        aspectRatio: staticAspectRatio,
        brandName: mentionBusiness ? brandName : "Brand",
        badge: staticBadge,
        headline: staticHeadline,
        subheadline: staticSubheadline,
        bullets: staticBullets,
        cta: staticCta,
        accentColor,
        primaryColor: primary,
      });
    }

    if (!activeSlide || !slideshowDef) return "";
    return buildTikTokSlideHtml({
      visualMode,
      role: activeSlide.role,
      slideNumber: safeSlideIndex + 1,
      totalSlides: slides.length,
      kicker: activeSlide.kicker,
      headline: activeSlide.headline || slideshowDef.previewHeadline,
      supportingCopy: activeSlide.supportingCopy,
      callToAction: activeSlide.callToAction,
      textPosition: activeSlide.textPosition,
      brandName: mentionBusiness ? brandName : "Daily Notes",
      aspectRatio: slideAspectRatio,
      colors: {
        primary,
        accent: accentColor,
        dark: "#141318",
        light: "#FAF9F7",
      },
    });
  }, [
    template,
    brandPrimaryColor,
    overlayStyle,
    videoOverlayText,
    mentionBusiness,
    brandName,
    activeScene,
    durationSeconds,
    audioMode,
    staticAspectRatio,
    staticBadge,
    staticHeadline,
    staticSubheadline,
    staticBullets,
    staticCta,
    accentColor,
    activeSlide,
    slideshowDef,
    visualMode,
    safeSlideIndex,
    slides.length,
    slideAspectRatio,
  ]);

  async function launchGeneration(intent: "save" | "schedule") {
    const toneMeta =
      TONE_OPTIONS.find((item) => item.id === tone) ?? TONE_OPTIONS[1];
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const suggestedDate =
      intent === "schedule" ? tomorrow.toISOString().slice(0, 10) : undefined;

    if (template.kind === "VIDEO_OVERLAY" || template.kind === "AI_UGC") {
      const sceneCue =
        template.kind === "VIDEO_OVERLAY"
          ? (activeScene && "promptCue" in activeScene
              ? activeScene.promptCue
              : template.videoOverlay?.brollPrompt) ?? ""
          : (activeScene && "visualCue" in activeScene
              ? activeScene.visualCue
              : "") ?? "";

      const composedPrompt = [
        prompt.trim()
          ? prompt.trim()
          : `Create a ${durationSeconds}s ${template.name} vertical video`,
        `Visual scene: ${sceneCue}.`,
        `TikTok text overlay (${overlayStyle}): "${videoOverlayText.trim()}".`,
        `Audio: ${audioMode === "ambient" ? "subtle ambient background track" : "muted so user can pick a trending TikTok sound"}.`,
        `Style tone: ${toneMeta.label} (${toneMeta.promptHint}).`,
        mentionBusiness
          ? `Naturally mention ${brandName}.`
          : "Keep it organic and unbranded without directly naming the business.",
      ]
        .filter(Boolean)
        .join(" ");

      openQuickCreate({
        workspaceId,
        source: "STUDIO",
        platform,
        initialFormat: "REEL",
        initialPrompt: composedPrompt.slice(0, 1200),
        suggestedDate,
      });
      return;
    }

    if (template.kind === "STATIC_AD") {
      setStaticRenderLoading(true);
      setStaticRenderError(null);
      try {
        const response = await fetch("/api/studio/render-static", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            workspaceId,
            mode:
              creationMode === "ai_recreate"
                ? "ai_reference_recreate"
                : "playwright_html",
            layoutKey: template.staticAd?.layoutKey ?? "product_callouts",
            aspectRatio: staticAspectRatio,
            templateName: template.name,
            templatePreviewUrl: template.previewMediaUrl,
            badge: staticBadge,
            headline: staticHeadline,
            subheadline: staticSubheadline,
            bullets: staticBullets.filter(Boolean),
            cta: staticCta,
            accentColor,
            extraDirection: prompt.trim() || undefined,
            saveToLibrary: true,
          }),
        });
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.error || `Render failed (${response.status})`);
        }
        setStaticRenderResult({
          previewDataUrl: data.previewDataUrl,
          engineUsed: data.engineUsed,
          latencyMs: data.latencyMs,
          libraryUrl: data.createdProject?.libraryUrl ?? "/app/library",
        });
      } catch (err) {
        setStaticRenderError(
          err instanceof Error ? err.message : "Failed to render static ad.",
        );
      } finally {
        setStaticRenderLoading(false);
      }
      return;
    }

    // SLIDESHOW
    const slideSummary = slides
      .map(
        (slide, idx) =>
          `Slide ${idx + 1}: ${slide.headline}${slide.supportingCopy ? ` (${slide.supportingCopy})` : ""}`,
      )
      .join(" | ");

    const composedPrompt = [
      prompt.trim()
        ? prompt.trim()
        : `Create a ${slideCount}-slide ${template.name} post (${slideAspectRatio})`,
      `Style tone: ${toneMeta.label} (${toneMeta.promptHint}).`,
      mentionBusiness
        ? `Naturally mention ${brandName}.`
        : "Keep it organic and unbranded without directly naming the business.",
      hasCustomEdits ? `Use these edited slide beats: ${slideSummary}` : "",
    ]
      .filter(Boolean)
      .join(" ");

    openQuickCreate({
      workspaceId,
      source: "STUDIO",
      platform,
      initialFormat: "SLIDESHOW",
      initialSlideshowTemplateId: slideshowDef?.id,
      initialSlideshowVisualMode: visualMode,
      initialPrompt: composedPrompt.slice(0, 1200),
      suggestedDate,
    });
  }

  // Scaled preview dimensions:
  // 9:16 -> 1080x1920 scaled by 0.266667 = 288x512
  // 4:5  -> 1080x1350 scaled by 0.32 = 345.6x432
  const previewScale = isFourByFive ? 0.32 : 0.266667;
  const previewWidthPx = isFourByFive ? 346 : 288;
  const previewHeightPx = isFourByFive ? 432 : 512;
  const iframeRawHeight = isFourByFive ? 1350 : 1920;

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
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-semibold tracking-[-0.025em] text-[#18181B] sm:text-2xl">
                {template.name}
              </h1>
              <span className="rounded-md bg-[#F3F1EC] px-2 py-0.5 text-[11px] font-medium text-[#52525B]">
                {template.kindLabel}
              </span>
            </div>
            <p className="text-xs text-[#71717A]">{template.tagline}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={resetAllCopy}
          className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-[rgba(24,24,27,0.09)] bg-white px-3 text-xs font-medium text-[#52525B] transition hover:border-[rgba(24,24,27,0.2)] hover:text-[#18181B]"
        >
          <RotateCcw size={13} />
          Reset copy
        </button>
      </div>

      {/* Split-screen Editor */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left column: Simple, beginner-friendly stacked cards */}
        <div className="space-y-4 lg:col-span-5">
          {/* Creation Mode: AI Recreate vs Direct Template */}
          <section className="rounded-[14px] border border-[rgba(24,24,27,0.09)] bg-white p-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#71717A]">
              How to create this
            </p>
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setCreationMode("ai_recreate")}
                className={`rounded-[10px] border p-2.5 text-left transition ${
                  creationMode === "ai_recreate"
                    ? "border-[#18181B] bg-[#FAF9F7]"
                    : "border-[rgba(24,24,27,0.09)] bg-white hover:border-[rgba(24,24,27,0.22)]"
                }`}
              >
                <div className="text-xs font-semibold text-[#18181B]">
                  AI Recreate
                </div>
                <p className="mt-0.5 text-[11px] leading-4 text-[#71717A]">
                  Use as visual reference with your brand’s real photos.
                </p>
              </button>
              <button
                type="button"
                onClick={() => setCreationMode("direct_template")}
                className={`rounded-[10px] border p-2.5 text-left transition ${
                  creationMode === "direct_template"
                    ? "border-[#18181B] bg-[#FAF9F7]"
                    : "border-[rgba(24,24,27,0.09)] bg-white hover:border-[rgba(24,24,27,0.22)]"
                }`}
              >
                <div className="text-xs font-semibold text-[#18181B]">
                  Direct Template
                </div>
                <p className="mt-0.5 text-[11px] leading-4 text-[#71717A]">
                  Render this exact layout with your edited text.
                </p>
              </button>
            </div>
          </section>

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
                  onClick={() => handleMentionChange(true)}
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
                  onClick={() => handleMentionChange(false)}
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

          {/* VIDEO_OVERLAY & AI_UGC Controls */}
          {(template.kind === "VIDEO_OVERLAY" || template.kind === "AI_UGC") && (
            <>
              {/* Scene / Creator picker */}
              {sceneOptions.length > 0 && (
                <section className="rounded-[14px] border border-[rgba(24,24,27,0.09)] bg-white p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#71717A]">
                    {template.kind === "VIDEO_OVERLAY"
                      ? template.videoOverlay?.sceneLabel ?? "Background scene"
                      : "Creator persona"}
                  </p>
                  <div className="mt-2.5 grid grid-cols-1 gap-2">
                    {sceneOptions.map((option) => {
                      const active = option.id === selectedSceneId;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          onClick={() => setSelectedSceneId(option.id)}
                          className={`rounded-[10px] border px-3 py-2.5 text-left transition ${
                            active
                              ? "border-[#18181B] bg-[#FAF9F7]"
                              : "border-[rgba(24,24,27,0.09)] bg-white hover:border-[rgba(24,24,27,0.22)]"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[#18181B]">
                              {option.label}
                            </span>
                            {active && (
                              <span className="size-2 rounded-full bg-[#EA5837]" />
                            )}
                          </div>
                          <p className="mt-0.5 text-[11px] text-[#71717A]">
                            {option.detail}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Audio */}
              <section className="rounded-[14px] border border-[rgba(24,24,27,0.09)] bg-white p-4">
                <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#71717A]">
                  Audio
                </p>
                <div className="mt-2.5 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setAudioMode("ambient")}
                    className={`flex items-center gap-2 rounded-[10px] border px-3 py-2.5 text-left text-xs font-semibold transition ${
                      audioMode === "ambient"
                        ? "border-[#18181B] bg-[#18181B] text-white"
                        : "border-[rgba(24,24,27,0.1)] bg-[#FAF9F7] text-[#52525B]"
                    }`}
                  >
                    <Volume2 size={14} />
                    Ambient track
                  </button>
                  <button
                    type="button"
                    onClick={() => setAudioMode("muted")}
                    className={`flex items-center gap-2 rounded-[10px] border px-3 py-2.5 text-left text-xs font-semibold transition ${
                      audioMode === "muted"
                        ? "border-[#18181B] bg-[#18181B] text-white"
                        : "border-[rgba(24,24,27,0.1)] bg-[#FAF9F7] text-[#52525B]"
                    }`}
                  >
                    <VolumeX size={14} />
                    Muted (TikTok sound)
                  </button>
                </div>
              </section>

              {/* Length (seconds) */}
              <section className="rounded-[14px] border border-[rgba(24,24,27,0.09)] bg-white p-4">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#71717A]">
                    Length
                  </p>
                  <div className="inline-flex rounded-[8px] border border-[rgba(24,24,27,0.09)] bg-[#FAF9F7] p-0.5">
                    {(["TIKTOK", "INSTAGRAM"] as const).map((item) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() => setPlatform(item)}
                        className={`rounded-[6px] px-2 py-0.5 text-[11px] font-semibold transition ${
                          platform === item
                            ? "bg-white text-[#18181B] shadow-sm"
                            : "text-[#71717A]"
                        }`}
                      >
                        {item === "TIKTOK" ? "TikTok" : "Reels"}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {VIDEO_DURATION_OPTIONS.map((sec) => {
                    const active = durationSeconds === sec;
                    return (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => setDurationSeconds(sec)}
                        className={`rounded-[10px] border px-3.5 py-2 text-xs font-semibold tabular-nums transition ${
                          active
                            ? "border-[#18181B] bg-[#18181B] text-white"
                            : "border-[rgba(24,24,27,0.1)] bg-[#FAF9F7] text-[#52525B] hover:border-[rgba(24,24,27,0.25)]"
                        }`}
                      >
                        {sec} seconds
                      </button>
                    );
                  })}
                </div>
                <p className="mt-2 text-xs text-[#71717A]">
                  10–15 seconds is ideal for quick reads and replays.
                </p>
              </section>

              {/* TikTok Text Style */}
              <section className="rounded-[14px] border border-[rgba(24,24,27,0.09)] bg-white p-4">
                <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#71717A]">
                  Text overlay look
                </p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {OVERLAY_STYLE_OPTIONS.map((style) => {
                    const active = overlayStyle === style.id;
                    return (
                      <button
                        key={style.id}
                        type="button"
                        onClick={() => setOverlayStyle(style.id)}
                        className={`rounded-[10px] border px-3 py-1.5 text-xs font-semibold transition ${
                          active
                            ? "border-[#18181B] bg-[#18181B] text-white"
                            : "border-[rgba(24,24,27,0.1)] bg-[#FAF9F7] text-[#52525B]"
                        }`}
                      >
                        {style.label}
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Direct On-Screen Text */}
              <section className="rounded-[14px] border border-[rgba(24,24,27,0.09)] bg-white p-4">
                <label
                  htmlFor="video-overlay-text"
                  className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#71717A]"
                >
                  On-screen text
                </label>
                <textarea
                  id="video-overlay-text"
                  rows={4}
                  value={videoOverlayText}
                  onChange={(event) => {
                    setHasCustomEdits(true);
                    setVideoOverlayText(event.target.value.slice(0, 280));
                  }}
                  className="mt-2 w-full resize-none rounded-[10px] border border-[rgba(24,24,27,0.1)] bg-[#FAF9F7] p-3 text-sm text-[#18181B] outline-none focus:border-[#EA5837] focus:bg-white"
                />
                <p className="mt-1.5 text-xs text-[#71717A]">
                  Updates the live TikTok Sans preview on the right immediately.
                </p>
              </section>
            </>
          )}

          {/* STATIC_AD Controls */}
          {template.kind === "STATIC_AD" && (
            <>
              <section className="rounded-[14px] border border-[rgba(24,24,27,0.09)] bg-white p-4 space-y-3.5">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#71717A]">
                    Size &amp; accent
                  </p>
                  <div className="inline-flex rounded-[8px] border border-[rgba(24,24,27,0.09)] bg-[#FAF9F7] p-0.5">
                    {(["4:5", "9:16"] as const).map((ratio) => (
                      <button
                        key={ratio}
                        type="button"
                        onClick={() => setStaticAspectRatio(ratio)}
                        className={`rounded-[6px] px-2.5 py-1 text-[11px] font-semibold transition ${
                          staticAspectRatio === ratio
                            ? "bg-white text-[#18181B] shadow-sm"
                            : "text-[#71717A]"
                        }`}
                      >
                        {ratio === "4:5" ? "4:5 Feed" : "9:16 Story"}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-[#52525B]">Accent highlight</span>
                  <div className="flex items-center gap-1.5">
                    {ACCENT_SWATCHES.map((swatch) => {
                      const selected =
                        accentColor.toLowerCase() === swatch.hex.toLowerCase();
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

              <section className="rounded-[14px] border border-[rgba(24,24,27,0.09)] bg-white p-4 space-y-3">
                <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#71717A]">
                  Edit ad copy directly
                </p>
                <div>
                  <label
                    htmlFor="static-badge-input"
                    className="block text-[11px] font-medium text-[#52525B]"
                  >
                    Top tag
                  </label>
                  <input
                    id="static-badge-input"
                    type="text"
                    value={staticBadge}
                    onChange={(event) => {
                      setHasCustomEdits(true);
                      setStaticBadge(event.target.value);
                    }}
                    className="mt-1 h-9 w-full rounded-[10px] border border-[rgba(24,24,27,0.1)] bg-[#FAF9F7] px-3 text-xs text-[#18181B] outline-none focus:border-[#EA5837] focus:bg-white"
                  />
                </div>
                <div>
                  <label
                    htmlFor="static-headline-input"
                    className="block text-[11px] font-medium text-[#52525B]"
                  >
                    Main headline
                  </label>
                  <textarea
                    id="static-headline-input"
                    rows={2}
                    value={staticHeadline}
                    onChange={(event) => {
                      setHasCustomEdits(true);
                      setStaticHeadline(event.target.value);
                    }}
                    className="mt-1 w-full resize-none rounded-[10px] border border-[rgba(24,24,27,0.1)] bg-[#FAF9F7] p-2.5 text-sm text-[#18181B] outline-none focus:border-[#EA5837] focus:bg-white"
                  />
                </div>
                <div>
                  <label
                    htmlFor="static-subheadline-input"
                    className="block text-[11px] font-medium text-[#52525B]"
                  >
                    Supporting line
                  </label>
                  <input
                    id="static-subheadline-input"
                    type="text"
                    value={staticSubheadline}
                    onChange={(event) => {
                      setHasCustomEdits(true);
                      setStaticSubheadline(event.target.value);
                    }}
                    className="mt-1 h-9 w-full rounded-[10px] border border-[rgba(24,24,27,0.1)] bg-[#FAF9F7] px-3 text-xs text-[#18181B] outline-none focus:border-[#EA5837] focus:bg-white"
                  />
                </div>
                {staticBullets.length > 0 && (
                  <div className="space-y-2">
                    <span className="block text-[11px] font-medium text-[#52525B]">
                      Key callouts
                    </span>
                    {staticBullets.slice(0, 3).map((bullet, idx) => (
                      <input
                        key={idx}
                        type="text"
                        value={bullet}
                        onChange={(event) => {
                          setHasCustomEdits(true);
                          setStaticBullets((prev) =>
                            prev.map((item, i) =>
                              i === idx ? event.target.value : item,
                            ),
                          );
                        }}
                        className="h-9 w-full rounded-[10px] border border-[rgba(24,24,27,0.1)] bg-[#FAF9F7] px-3 text-xs text-[#18181B] outline-none focus:border-[#EA5837] focus:bg-white"
                      />
                    ))}
                  </div>
                )}
                <div>
                  <label
                    htmlFor="static-cta-input"
                    className="block text-[11px] font-medium text-[#52525B]"
                  >
                    Button / CTA
                  </label>
                  <input
                    id="static-cta-input"
                    type="text"
                    value={staticCta}
                    onChange={(event) => {
                      setHasCustomEdits(true);
                      setStaticCta(event.target.value);
                    }}
                    className="mt-1 h-9 w-full rounded-[10px] border border-[rgba(24,24,27,0.1)] bg-[#FAF9F7] px-3 text-xs text-[#18181B] outline-none focus:border-[#EA5837] focus:bg-white"
                  />
                </div>
              </section>
            </>
          )}

          {/* SLIDESHOW Controls */}
          {template.kind === "SLIDESHOW" && slideshowDef && (
            <>
              <section className="rounded-[14px] border border-[rgba(24,24,27,0.09)] bg-white p-4 space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="studio-visual-style"
                    className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#71717A]"
                  >
                    Visual look
                  </label>
                  <div className="inline-flex rounded-[8px] border border-[rgba(24,24,27,0.09)] bg-[#FAF9F7] p-0.5">
                    {(
                      [
                        { platform: "TIKTOK", ratio: "9:16", label: "TikTok 9:16" },
                        { platform: "INSTAGRAM", ratio: "4:5", label: "IG 4:5" },
                      ] as const
                    ).map((item) => {
                      const active =
                        platform === item.platform &&
                        slideAspectRatio === item.ratio;
                      return (
                        <button
                          key={item.label}
                          type="button"
                          onClick={() => {
                            setPlatform(item.platform);
                            setSlideAspectRatio(item.ratio);
                          }}
                          className={`rounded-[6px] px-2.5 py-1 text-[11px] font-semibold transition ${
                            active
                              ? "bg-white text-[#18181B] shadow-sm"
                              : "text-[#71717A] hover:text-[#18181B]"
                          }`}
                        >
                          {item.label}
                        </button>
                      );
                    })}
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
                      const selected =
                        accentColor.toLowerCase() === swatch.hex.toLowerCase();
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
                          updateActiveSlide({
                            supportingCopy: event.target.value,
                          })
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
                            updateActiveSlide({
                              callToAction: event.target.value,
                            })
                          }
                          placeholder="Try it free"
                          className="mt-1 h-9 w-full rounded-[10px] border border-[rgba(24,24,27,0.1)] bg-[#FAF9F7] px-3 text-xs text-[#18181B] outline-none placeholder:text-[#A1A1AA] focus:border-[#EA5837] focus:bg-white"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </section>
            </>
          )}

          {/* Style / Tone (shared for Slideshow, Video, AI UGC) */}
          {template.kind !== "STATIC_AD" && (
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
                        if (template.kind === "SLIDESHOW") {
                          regenerateStarterSlides({ nextTone: option.id });
                        }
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
          )}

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
              placeholder={`What should this ${template.name.toLowerCase()} focus on for ${brandName}?`}
              className="mt-2 w-full resize-none rounded-[10px] border border-[rgba(24,24,27,0.1)] bg-[#FAF9F7] p-3 text-sm text-[#18181B] outline-none placeholder:text-[#A1A1AA] focus:border-[#EA5837] focus:bg-white"
            />
            <p className="mt-1.5 text-xs text-[#71717A]">
              {template.kind === "VIDEO_OVERLAY"
                ? "The B-roll clip is generated or pulled automatically — only the text and angle change."
                : "Leave blank and BrandForge will tailor the copy to your brand automatically."}
            </p>
          </section>
        </div>

        {/* Right column: Sticky studio canvas with live scaled preview */}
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

            {/* Centered crisp scaled HTML/CSS stage */}
            <div className="flex flex-1 flex-col items-center justify-center py-6">
              <div className="flex items-center gap-3 sm:gap-5">
                {template.kind === "SLIDESHOW" && (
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
                )}

                <div
                  className="relative overflow-hidden rounded-[22px] border border-[rgba(24,24,27,0.14)] bg-[#141318] shadow-[0_24px_60px_rgba(24,24,27,0.18)]"
                  style={{
                    width: `${previewWidthPx}px`,
                    height: `${previewHeightPx}px`,
                  }}
                >
                  <iframe
                    title={`${template.name} live preview`}
                    srcDoc={previewHtml}
                    sandbox=""
                    className="pointer-events-none origin-top-left border-0"
                    style={{
                      width: "1080px",
                      height: `${iframeRawHeight}px`,
                      transform: `scale(${previewScale})`,
                    }}
                  />
                  <span className="pointer-events-none absolute bottom-3 left-3 rounded-md bg-black/65 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm">
                    {template.kind === "SLIDESHOW"
                      ? `Slide ${safeSlideIndex + 1} / ${slides.length}`
                      : template.kind === "STATIC_AD"
                        ? `${staticAspectRatio} Static Ad`
                        : `${durationSeconds}s · Example preview`}
                  </span>
                </div>

                {template.kind === "SLIDESHOW" && (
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
                )}
              </div>

              {template.kind === "SLIDESHOW" && (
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
              )}

              <p className="mt-4 max-w-md text-center text-xs leading-5 text-[#71717A]">
                {template.kind === "VIDEO_OVERLAY" || template.kind === "AI_UGC"
                  ? `A live layout preview of ${template.name}. Your finished ${durationSeconds}s vertical video replaces this once you generate.`
                  : template.kind === "STATIC_AD"
                    ? `Live ${staticAspectRatio} preview of ${template.name}. Click Generate & Save to render and save to your library.`
                    : `Live ${slideAspectRatio} preview of ${template.name}. Click Generate & Save to render crisp 1080px slides.`}
              </p>

              <button
                type="button"
                disabled={staticRenderLoading}
                onClick={() => void launchGeneration("save")}
                className="mt-4 inline-flex h-10 items-center gap-2 rounded-[10px] bg-[#18181B] px-5 text-xs font-semibold text-white transition hover:bg-[#EA5837] disabled:opacity-50"
              >
                <Wand2 size={14} />
                {staticRenderLoading
                  ? creationMode === "ai_recreate"
                    ? "Recreating with AI…"
                    : "Rendering crisp PNG…"
                  : template.kind === "SLIDESHOW"
                    ? `Generate full ${slideCount}-slide post`
                    : template.kind === "STATIC_AD"
                      ? creationMode === "ai_recreate"
                        ? "AI Recreate & save to Library"
                        : "Render crisp PNG & save"
                      : `Generate ${durationSeconds}s video`}
              </button>

              {staticRenderError ? (
                <p className="mt-3 max-w-md rounded-xl border border-[#C84B28]/25 bg-[#FFF3EF] px-3.5 py-2.5 text-center text-xs text-[#B53D20]">
                  {staticRenderError}
                </p>
              ) : null}

              {staticRenderResult ? (
                <div className="mt-4 w-full max-w-sm overflow-hidden rounded-2xl border border-[#18181B]/[0.09] bg-white p-3 text-left">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-[#246B45]">
                      Saved to Library ({Math.round(staticRenderResult.latencyMs / 100) / 10}s)
                    </span>
                    {staticRenderResult.libraryUrl ? (
                      <Link
                        href={staticRenderResult.libraryUrl}
                        className="text-[11px] font-semibold text-[#EA5837] hover:underline"
                      >
                        Open in Library →
                      </Link>
                    ) : null}
                  </div>
                  <img
                    src={staticRenderResult.previewDataUrl}
                    alt="Rendered static ad"
                    className="mt-2.5 w-full rounded-xl border border-[#18181B]/[0.08]"
                  />
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
