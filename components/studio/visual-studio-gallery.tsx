"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Layers, Send, SlidersHorizontal, X } from "lucide-react";

import { useQuickCreate } from "@/components/quick-create/quick-create-provider";
import {
  TIKTOK_SLIDESHOW_TEMPLATES,
  type TikTokSlideshowTemplate,
} from "@/lib/creatives/tiktok-slideshow/templates";

type StudioFilter =
  | "all"
  | "chats"
  | "text_lists"
  | "photo_story"
  | "comparison"
  | "product_proof";

const STUDIO_FILTERS: Array<{ id: StudioFilter; label: string }> = [
  { id: "all", label: "All formats" },
  { id: "chats", label: "Chats & Screenshots" },
  { id: "text_lists", label: "Bold Text & Lists" },
  { id: "photo_story", label: "Photo & Story" },
  { id: "comparison", label: "Before & After" },
  { id: "product_proof", label: "Product & Proof" },
];

function studioGroupForTemplate(template: TikTokSlideshowTemplate): StudioFilter {
  if (
    [
      "whatsapp_chat",
      "ai_chat_answer",
      "iphone_notes",
      "email_screenshot",
    ].includes(template.defaultVisualMode)
  ) {
    return "chats";
  }
  if (
    [
      "plain_text_highlight",
      "three_signs_list",
      "bold_stat_card",
    ].includes(template.defaultVisualMode) ||
    template.id === "hook-listicle" ||
    template.id === "things-i-wish-i-knew"
  ) {
    return "text_lists";
  }
  if (
    [
      "polaroid_scrapbook",
      "tiktok_white_box",
      "magazine_cover",
    ].includes(template.defaultVisualMode) ||
    template.id === "pov-storytime"
  ) {
    return "photo_story";
  }
  if (
    template.defaultVisualMode === "split_before_after" ||
    template.category === "comparison" ||
    template.id === "problem-solution"
  ) {
    return "comparison";
  }
  return "product_proof";
}

function starterPromptForTemplate(
  template: TikTokSlideshowTemplate,
  brandName: string,
): string {
  switch (template.id) {
    case "whatsapp-recommendation":
      return `A casual WhatsApp chat where a friend recommends ${brandName} to solve an everyday problem`;
    case "ai-chat-recommendation":
      return `Someone asks AI for the best way to solve a common problem and it recommends ${brandName}`;
    case "plain-text-callout":
      return `A witty plain-text reminder for people who have been meaning to try ${brandName}`;
    case "email-inbox-note":
      return `A short founder email update sharing what makes ${brandName} different this week`;
    case "three-signs-checklist":
      return `3 unmistakable signs it is time to switch to ${brandName}`;
    case "notes-app-checklist":
      return `A save-worthy iPhone Notes checklist for getting better results with ${brandName}`;
    case "scrapbook-day-in-life":
      return `Behind the scenes at ${brandName} — 5 small details our customers love`;
    case "magazine-feature":
      return `Editorial spotlight on the craft and signature offering behind ${brandName}`;
    case "stat-callout-deck":
      return `Key takeaways showing what changes when you use ${brandName} every week`;
    default:
      return `${template.hookFormula.replace("[topic]", brandName).replace("[brand]", brandName)}`;
  }
}

function TemplateVisualPreview({
  template,
  brandName,
}: {
  template: TikTokSlideshowTemplate;
  brandName: string;
}) {
  const mode = template.defaultVisualMode;

  if (mode === "whatsapp_chat") {
    return (
      <div className="flex flex-col overflow-hidden bg-[#EFEAE2]">
        <div className="flex items-center justify-between bg-[#075E54] px-3 py-2 text-white">
          <div className="flex items-center gap-2">
            <span className="grid size-6 place-items-center rounded-full bg-[#25D366] text-[10px] font-bold text-[#075E54]">
              {brandName.slice(0, 1).toUpperCase()}
            </span>
            <div className="leading-tight">
              <p className="text-[11px] font-semibold">{brandName}</p>
              <p className="text-[9px] text-white/75">online</p>
            </div>
          </div>
          <span className="rounded bg-black/20 px-1.5 py-0.5 text-[9px] font-medium">
            WhatsApp
          </span>
        </div>
        <div className="space-y-2 p-3 text-[11px] leading-4 text-[#111B21]">
          <div className="max-w-[85%] rounded-xl rounded-tl-sm bg-white px-2.5 py-2 shadow-xs">
            still spending hours trying to figure this out every week
          </div>
          <div className="ml-auto max-w-[85%] rounded-xl rounded-tr-sm bg-[#D9FDD3] px-2.5 py-2 shadow-xs">
            why not just try {brandName}? took me 2 mins ✓✓
          </div>
          <div className="max-w-[80%] rounded-xl rounded-tl-sm bg-white px-2.5 py-2 shadow-xs">
            ok honestly setting it up tonight
          </div>
        </div>
      </div>
    );
  }

  if (mode === "ai_chat_answer") {
    return (
      <div className="space-y-2.5 bg-white p-3.5 text-[#18181B]">
        <div className="flex items-center justify-between text-[10px] text-[#71717A]">
          <span className="font-semibold text-[#18181B]">AI Chat</span>
          <span>5 slides</span>
        </div>
        <div className="ml-auto max-w-[85%] rounded-2xl bg-[#F4F4F5] px-3 py-2 text-[10.5px] leading-4 text-[#27272A]">
          What&apos;s the easiest way to stay consistent without overthinking it?
        </div>
        <div className="space-y-1.5 text-[11px] leading-4">
          <p className="font-semibold text-[#18181B]">
            Yes. Keep one repeatable system — {brandName} is built for this.
          </p>
          <p className="text-[10.5px] text-[#52525B]">
            It handles the heavy lifting so you only review and approve.
          </p>
        </div>
      </div>
    );
  }

  if (mode === "plain_text_highlight") {
    return (
      <div className="flex min-h-[196px] flex-col justify-between bg-white p-4 text-[#18181B]">
        <span className="text-[10px] font-medium text-[#71717A]">
          Plain text
        </span>
        <div className="my-2 space-y-1.5">
          <p className="text-[15px] font-extrabold leading-5 tracking-[-0.02em]">
            To the person who kept putting this off:
          </p>
          <p className="text-[15px] font-extrabold leading-5 tracking-[-0.02em] text-[#EA5837]">
            we&apos;re sorry it took this long to reach you.
          </p>
          <p className="pt-1 text-[11px] font-medium text-[#52525B]">
            {brandName} keeps it simple.
          </p>
        </div>
        <span className="text-[10px] font-bold text-[#18181B]">
          {brandName}.
        </span>
      </div>
    );
  }

  if (mode === "email_screenshot") {
    return (
      <div className="bg-[#F2F2F7] p-3 text-[#18181B]">
        <div className="mb-2 flex items-center justify-between text-[10px] font-semibold text-[#2563EB]">
          <span>‹ Inbox</span>
          <span className="text-[#71717A]">Just now</span>
        </div>
        <div className="rounded-xl bg-white p-3 shadow-xs">
          <div className="flex items-center gap-2 border-b border-zinc-100 pb-2">
            <span className="grid size-6 place-items-center rounded-full bg-[#18181B] text-[10px] font-bold text-white">
              {brandName.slice(0, 1).toUpperCase()}
            </span>
            <div className="min-w-0 leading-tight">
              <p className="truncate text-[11px] font-semibold">{brandName}</p>
              <p className="text-[9px] text-[#71717A]">To: You</p>
            </div>
          </div>
          <p className="mt-2 text-[11.5px] font-bold leading-4">
            Re: Quick update before this weekend
          </p>
          <p className="mt-1 text-[10px] leading-4 text-[#52525B]">
            Thought you&apos;d want first look before everything fills up…
          </p>
        </div>
      </div>
    );
  }

  if (mode === "three_signs_list") {
    return (
      <div className="bg-[#FAF9F7] p-3.5 text-[#18181B]">
        <p className="text-[13px] font-extrabold leading-4.5 tracking-[-0.02em] text-[#EA5837]">
          3 signs it&apos;s time for a simpler way
        </p>
        <div className="mt-3 space-y-2">
          {[
            "Starting from scratch every Monday",
            "Great ideas stuck in your notes app",
            "No time to film or edit daily",
          ].map((item, idx) => (
            <div key={item} className="flex items-start gap-2">
              <span className="grid size-5 shrink-0 place-items-center rounded-full bg-[#EA5837] text-[10px] font-bold text-white">
                {idx + 1}
              </span>
              <p className="text-[10.5px] font-medium leading-4 text-[#27272A]">
                {item}
              </p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (mode === "iphone_notes") {
    return (
      <div className="bg-[#FBF9F4] p-3.5 text-[#18181B]">
        <div className="flex items-center justify-between text-[10px] font-semibold text-[#D97706]">
          <span>‹ Notes</span>
          <span className="text-[#A1A1AA]">Today</span>
        </div>
        <p className="mt-2 text-[14px] font-bold leading-4.5 tracking-[-0.02em]">
          Save this checklist before you start
        </p>
        <div className="mt-2.5 space-y-1.5 text-[10.5px] text-[#3F3F46]">
          {[
            "Pick one clear topic per post",
            "Lead with a scroll-stopping hook",
            `Let ${brandName} handle the design`,
          ].map((line) => (
            <div key={line} className="flex items-center gap-2">
              <span className="grid size-3.5 shrink-0 place-items-center rounded-full border border-[#D97706] bg-[#FEF3C7] text-[8px] font-bold text-[#B45309]">
                ✓
              </span>
              <span className="truncate">{line}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (mode === "polaroid_scrapbook") {
    return (
      <div className="bg-[#F3EDE2] p-4 text-[#18181B]">
        <div className="relative mx-auto max-w-[200px] -rotate-1 rounded-[6px] bg-white p-2.5 pb-4 shadow-md">
          <span className="absolute -top-2 left-1/2 h-3.5 w-14 -translate-x-1/2 rounded-xs bg-[#EED9B7]/85" />
          <div className="grid h-24 place-items-center rounded-xs bg-[#E5DFD3] text-center">
            <span className="text-xs font-semibold text-[#52525B]">
              {brandName}
            </span>
          </div>
          <p className="mt-2.5 text-center text-[11px] font-bold leading-3.5 text-[#18181B]">
            Little moments from this week
          </p>
        </div>
      </div>
    );
  }

  if (mode === "magazine_cover") {
    return (
      <div className="flex min-h-[196px] flex-col justify-between bg-[#18181B] p-4 text-white">
        <div className="border-y border-white/30 py-1.5 text-center">
          <p className="truncate font-serif text-lg tracking-[0.14em] uppercase">
            {brandName}
          </p>
          <p className="text-[8px] tracking-[0.2em] text-white/70">
            ISSUE 01 · EDITORIAL
          </p>
        </div>
        <div className="mt-4">
          <p className="font-serif text-[17px] leading-5">
            The quiet craft behind every detail we make
          </p>
          <p className="mt-1.5 text-[10px] text-white/65">Swipe to read →</p>
        </div>
      </div>
    );
  }

  if (mode === "tiktok_white_box") {
    return (
      <div className="flex min-h-[196px] flex-col justify-between bg-[#1F1D24] p-3.5 text-white">
        <div className="flex gap-1">
          {[0, 1, 2, 3, 4].map((idx) => (
            <span
              key={idx}
              className={`h-0.5 flex-1 rounded-full ${
                idx === 0 ? "bg-white" : "bg-white/25"
              }`}
            />
          ))}
        </div>
        <div className="my-4 text-center">
          <span className="inline rounded-md bg-white px-2 py-1 text-[12px] font-extrabold leading-6 text-[#111111] box-decoration-clone">
            POV: you finally found a simpler way with {brandName}
          </span>
        </div>
        <div className="flex items-center justify-between text-[9px] text-white/75">
          <span>@{brandName.toLowerCase().replaceAll(/\s+/g, "")}</span>
          <span>Swipe →</span>
        </div>
      </div>
    );
  }

  if (mode === "split_before_after") {
    return (
      <div className="space-y-2.5 bg-[#141318] p-3.5 text-white">
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-2.5">
            <span className="rounded bg-red-500 px-1.5 py-0.5 text-[8px] font-bold uppercase">
              Before
            </span>
            <p className="mt-2 text-[10.5px] leading-3.5 text-white/85">
              Juggling everything manually
            </p>
          </div>
          <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-2.5">
            <span className="rounded bg-emerald-500 px-1.5 py-0.5 text-[8px] font-bold uppercase">
              After
            </span>
            <p className="mt-2 text-[10.5px] leading-3.5 text-white/95">
              Consistent posts with {brandName}
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (mode === "bold_stat_card") {
    return (
      <div className="flex min-h-[184px] flex-col justify-between bg-[#141318] p-4 text-white">
        <span className="w-fit rounded-md bg-white/10 px-2 py-0.5 text-[9px] font-bold tracking-wider text-[#EA5837]">
          KEY STAT
        </span>
        <div>
          <p className="text-3xl font-black leading-none text-[#EA5837]">01</p>
          <p className="mt-2 text-[13px] font-bold leading-4.5">
            {template.previewHeadline}
          </p>
        </div>
        <span className="text-[10px] text-white/60">{brandName}</span>
      </div>
    );
  }

  // Default stylized editorial/listicle preview
  const isLight = template.previewBg.toLowerCase().startsWith("#f");
  return (
    <div
      className="flex min-h-[180px] flex-col justify-between p-4"
      style={{ backgroundColor: template.previewBg }}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className="rounded-md px-2 py-0.5 text-[9px] font-bold tracking-wider text-white"
          style={{ backgroundColor: template.previewAccent }}
        >
          {template.previewBadge}
        </span>
        <span
          className={`text-[10px] font-medium tabular-nums ${
            isLight ? "text-[#52525B]" : "text-white/70"
          }`}
        >
          {template.defaultSlideCount} slides
        </span>
      </div>
      <p
        className={`mt-4 text-[14px] font-bold leading-5 ${
          isLight ? "text-[#18181B]" : "text-white"
        }`}
      >
        {template.previewHeadline}
      </p>
      <p
        className={`mt-3 text-[10px] font-medium ${
          isLight ? "text-[#71717A]" : "text-white/65"
        }`}
      >
        {brandName} · Swipe →
      </p>
    </div>
  );
}

export function VisualStudioGallery({
  workspaceId,
  brandName,
}: {
  workspaceId: string;
  brandName: string;
}) {
  const quickCreate = useQuickCreate();
  const [activeFilter, setActiveFilter] = useState<StudioFilter>("all");
  const [selectedTemplate, setSelectedTemplate] =
    useState<TikTokSlideshowTemplate | null>(null);
  const [prompt, setPrompt] = useState("");

  const visibleTemplates =
    activeFilter === "all"
      ? TIKTOK_SLIDESHOW_TEMPLATES
      : TIKTOK_SLIDESHOW_TEMPLATES.filter(
          (template) => studioGroupForTemplate(template) === activeFilter,
        );

  function launchQuickCreate(
    template: TikTokSlideshowTemplate | null,
    customPrompt?: string,
  ) {
    const finalPrompt =
      customPrompt?.trim() ||
      prompt.trim() ||
      (template ? starterPromptForTemplate(template, brandName) : "");

    quickCreate.openQuickCreate({
      workspaceId,
      source: "STUDIO",
      platform: "TIKTOK",
      initialFormat: "SLIDESHOW",
      initialSlideshowTemplateId: template?.id,
      initialSlideshowVisualMode: template?.defaultVisualMode,
      initialPrompt: finalPrompt,
    });
  }

  return (
    <div className="relative pb-28">
      {/* Filter Bar */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5" role="tablist">
          {STUDIO_FILTERS.map((filter) => {
            const active = activeFilter === filter.id;
            return (
              <button
                key={filter.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveFilter(filter.id)}
                className={`rounded-[10px] px-3.5 py-2 text-xs font-medium transition ${
                  active
                    ? "bg-[#18181B] text-white"
                    : "border border-[rgba(24,24,27,0.09)] bg-white text-[#52525B] hover:border-[rgba(24,24,27,0.2)] hover:text-[#18181B]"
                }`}
              >
                {filter.label}
              </button>
            );
          })}
        </div>
        <span className="text-xs font-medium tabular-nums text-[#71717A]">
          {visibleTemplates.length} formats ready for {brandName}
        </span>
      </div>

      {/* Visual Masonry Gallery */}
      <div className="mt-6 columns-1 gap-4 space-y-4 sm:columns-2 lg:columns-3 xl:columns-4">
        {visibleTemplates.map((template) => {
          const isSelected = selectedTemplate?.id === template.id;
          return (
            <article
              key={template.id}
              onClick={() => setSelectedTemplate(isSelected ? null : template)}
              className={`group break-inside-avoid cursor-pointer overflow-hidden rounded-[16px] border bg-white transition ${
                isSelected
                  ? "border-[#EA5837] ring-2 ring-[#EA5837]/20"
                  : "border-[rgba(24,24,27,0.09)] hover:border-[rgba(24,24,27,0.22)] hover:shadow-[0_12px_32px_rgba(24,24,27,0.08)]"
              }`}
            >
              <div className="relative">
                <TemplateVisualPreview
                  template={template}
                  brandName={brandName}
                />
                {isSelected && (
                  <span className="absolute right-2.5 top-2.5 grid size-6 place-items-center rounded-full bg-[#EA5837] text-white shadow">
                    <Check size={13} />
                  </span>
                )}
              </div>
              <div className="border-t border-[rgba(24,24,27,0.07)] p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-[13.5px] font-semibold text-[#18181B]">
                      {template.name}
                    </h2>
                    <p className="mt-0.5 text-[11.5px] leading-4 text-[#71717A]">
                      {template.tagline}
                    </p>
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between gap-2">
                  <span className="rounded-md bg-[#F3F1EC] px-2 py-0.5 text-[10px] font-medium tabular-nums text-[#52525B]">
                    {template.defaultSlideCount} slides · {template.categoryLabel}
                  </span>
                  <Link
                    href={`/app/studio/${template.id}`}
                    onClick={(event) => event.stopPropagation()}
                    className="inline-flex items-center gap-1 rounded-[8px] bg-[#18181B] px-2.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-[#EA5837]"
                  >
                    Open editor <ArrowRight size={12} />
                  </Link>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Floating Prompt Bar */}
      <div className="pointer-events-none fixed inset-x-0 bottom-5 z-40 flex justify-center px-4 lg:pl-64">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            launchQuickCreate(selectedTemplate, prompt);
          }}
          className="pointer-events-auto flex w-full max-w-[720px] flex-wrap items-center gap-2 rounded-[16px] border border-[rgba(24,24,27,0.16)] bg-[#18181B] p-2 text-white shadow-[0_20px_60px_rgba(24,24,27,0.28)] sm:flex-nowrap"
        >
          {selectedTemplate ? (
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-[10px] bg-white/12 px-2.5 py-1.5 text-xs font-medium text-white">
              <Layers size={13} className="text-[#EA5837]" />
              {selectedTemplate.shortLabel}
              <button
                type="button"
                onClick={() => setSelectedTemplate(null)}
                aria-label="Clear selected format"
                className="ml-0.5 text-white/60 hover:text-white"
              >
                <X size={12} />
              </button>
            </span>
          ) : (
            <span className="hidden shrink-0 items-center gap-1.5 rounded-[10px] bg-white/10 px-2.5 py-1.5 text-xs font-medium text-white/80 sm:inline-flex">
              <Layers size={13} className="text-[#EA5837]" />
              Auto format
            </span>
          )}
          <label htmlFor="visual-studio-prompt" className="sr-only">
            Describe what you want to create
          </label>
          <input
            id="visual-studio-prompt"
            value={prompt}
            onChange={(event) => setPrompt(event.target.value.slice(0, 500))}
            placeholder={`Describe what you want to create for ${brandName}…`}
            className="h-10 min-w-0 flex-1 bg-transparent px-2 text-sm text-white outline-none placeholder:text-white/50"
          />
          {selectedTemplate && (
            <Link
              href={`/app/studio/${selectedTemplate.id}`}
              className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-[10px] border border-white/15 bg-white/10 px-3 text-xs font-semibold text-white transition hover:bg-white/20"
            >
              <SlidersHorizontal size={13} />
              Edit
            </Link>
          )}
          <button
            type="submit"
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-[10px] bg-[#EA5837] px-4 text-xs font-semibold text-white transition hover:bg-[#D44828]"
          >
            Create <Send size={13} />
          </button>
        </form>
      </div>
    </div>
  );
}
