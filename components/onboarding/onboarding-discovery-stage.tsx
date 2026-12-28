"use client";

import { useRef } from "react";
import { Check, Globe, Image as ImageIcon, Loader2, Palette, Sparkles, Tag } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import type { DiscoveryItem } from "@/components/onboarding/discovery-list";
import { Safari } from "@/components/ui/magic/safari";
import { AnimatedBeam } from "@/components/ui/magic/animated-beam";
import { AnimatedList } from "@/components/ui/magic/animated-list";
import { BlurFade } from "@/components/ui/magic/blur-fade";
import { BorderBeam } from "@/components/ui/magic/border-beam";
import { AnimatedShinyText } from "@/components/ui/magic/animated-shiny-text";
import { TextAnimate } from "@/components/ui/magic/text-animate";
import { TypingAnimation } from "@/components/ui/magic/typing-animation";

export type OnboardingDiscoveryStageProps = {
  items: DiscoveryItem[];
  websiteHost: string | null;
  canonicalUrl: string | null;
  screenshotUrl: string | null;
  logoUrl: string | null;
  previewImages: string[];
  pagesProcessed: number;
  businessName?: string | null;
  shortDescription?: string | null;
  colours?: string[];
  fonts?: string[];
  offerings?: string[];
  imageCount?: number;
  pollWarning?: boolean;
};

function taskIcon(id: DiscoveryItem["id"]) {
  switch (id) {
    case "style":
      return Palette;
    case "offerings":
      return Tag;
    case "images":
      return ImageIcon;
    default:
      return Globe;
  }
}

/**
 * Phase 1 (Website Discovery) & Phase 2 (Brand Identity Reveal) unified
 * split-screen experience using Magic UI Safari, Animated Beam, Animated List,
 * Border Beam, Blur Fade, Animated Shiny Text, and Motion transitions.
 */
export function OnboardingDiscoveryStage({
  items,
  websiteHost,
  canonicalUrl,
  screenshotUrl,
  logoUrl,
  previewImages,
  pagesProcessed,
  businessName,
  shortDescription,
  colours = [],
  fonts = [],
  offerings = [],
  imageCount = 0,
  pollWarning = false,
}: OnboardingDiscoveryStageProps) {
  const prefersReducedMotion = useReducedMotion();
  const beamContainerRef = useRef<HTMLDivElement>(null);
  const websiteNodeRef = useRef<HTMLDivElement>(null);
  const engineNodeRef = useRef<HTMLDivElement>(null);

  const validColours = colours
    .map((c) => c.trim())
    .filter((c) => /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c))
    .slice(0, 5);
  const validFonts = fonts.map((f) => f.trim()).filter(Boolean).slice(0, 2);
  const validOfferings = offerings.map((o) => o.trim()).filter(Boolean).slice(0, 5);

  const hasBrandSignals = Boolean(
    logoUrl || validColours.length || validFonts.length || shortDescription || validOfferings.length,
  );
  const activeTask = items.find((item) => item.status === "active");
  const doneCount = items.filter((item) => item.status === "done").length;

  const displayTitle = businessName?.trim()
    ? `Understanding ${businessName.trim()}`
    : websiteHost
      ? `Discovering ${websiteHost}`
      : "Discovering your website";

  const statusPillLabel = pollWarning
    ? "Reconnecting to your scan…"
    : activeTask?.detail || activeTask?.label || "Preparing your brand brief…";

  return (
    <div className="mx-auto w-full max-w-5xl px-1 sm:px-2">
      {/* Compact top header */}
      <div className="mb-5 text-center sm:mb-6">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#18181B]/[0.09] bg-white px-3.5 py-1.5 text-xs font-medium shadow-[0_1px_2px_rgba(24,24,27,0.03)]">
          <span className="size-2 rounded-full bg-[#EA5837] animate-pulse motion-reduce:animate-none" />
          <AnimatedShinyText>{statusPillLabel}</AnimatedShinyText>
          <span className="ml-1 border-l border-[#18181B]/10 pl-2 text-[11px] tabular-nums text-[#71717A]">
            {doneCount}/{items.length}
          </span>
        </div>
        <div className="mt-2.5">
          <TextAnimate
            as="h1"
            className="font-serif text-[clamp(1.85rem,3.4vw,2.65rem)] font-normal leading-[1.08] tracking-[-0.02em] text-[#18181B]"
          >
            {displayTitle}
          </TextAnimate>
        </div>
      </div>

      {/* Split-screen desktop stage (stacks cleanly on mobile/tablet) */}
      <div className="grid items-start gap-5 lg:grid-cols-12">
        {/* LEFT: Website Safari Frame + Animated Beam into BrandForge + Extracted Photo Strip */}
        <div className="flex flex-col gap-3.5 lg:col-span-6">
          <div className="relative rounded-2xl">
            <Safari
              url={canonicalUrl || websiteHost}
              imageSrc={screenshotUrl}
              faviconUrl={logoUrl}
            />
            {!screenshotUrl && (
              <BorderBeam size={120} duration={7} colorFrom="#EA5837" colorTo="#F4A261" />
            )}
          </div>

          {/* Animated Beam bridge showing live signal extraction */}
          <div
            ref={beamContainerRef}
            className="relative flex items-center justify-between rounded-2xl border border-[#18181B]/[0.08] bg-white px-5 py-3.5 shadow-[0_1px_2px_rgba(24,24,27,0.03)]"
          >
            <div
              ref={websiteNodeRef}
              className="relative z-10 flex items-center gap-2.5 rounded-xl border border-[#18181B]/[0.09] bg-[#FAF9F7] px-3 py-2"
            >
              {logoUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={logoUrl}
                  alt=""
                  className="size-5 rounded object-contain"
                />
              ) : (
                <Globe size={15} className="text-[#52525B]" aria-hidden="true" />
              )}
              <div className="min-w-0">
                <p className="max-w-[115px] truncate text-xs font-semibold text-[#18181B]">
                  {websiteHost || "Your website"}
                </p>
                <p className="text-[10px] text-[#71717A]">
                  {pagesProcessed > 0
                    ? `${pagesProcessed} page${pagesProcessed === 1 ? "" : "s"} read`
                    : "Connecting…"}
                </p>
              </div>
            </div>

            <div className="relative z-10 hidden rounded-full border border-[#18181B]/[0.08] bg-[#FAF9F7] px-2.5 py-1 text-[10px] font-medium text-[#71717A] sm:block">
              Brand signals
            </div>

            <div
              ref={engineNodeRef}
              className="relative z-10 flex items-center gap-2 rounded-xl border border-[#EA5837]/20 bg-[#FFF3EF] px-3 py-2"
            >
              <Sparkles size={15} className="text-[#EA5837]" aria-hidden="true" />
              <div>
                <p className="text-xs font-semibold text-[#18181B]">BrandForge</p>
                <p className="text-[10px] text-[#EA5837]">Brand Brain</p>
              </div>
            </div>

            <AnimatedBeam
              containerRef={beamContainerRef}
              fromRef={websiteNodeRef}
              toRef={engineNodeRef}
              curvature={-14}
              duration={2.8}
            />
          </div>

          {/* Extracted brand imagery gallery (reveals progressively when photos arrive) */}
          {previewImages.length > 0 && (
            <BlurFade delay={0.08}>
              <div className="rounded-2xl border border-[#18181B]/[0.08] bg-white p-3.5 shadow-[0_1px_2px_rgba(24,24,27,0.03)]">
                <div className="mb-2.5 flex items-center justify-between">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#71717A]">
                    Website imagery discovered
                  </p>
                  <span className="rounded-full bg-[#F3F1EC] px-2 py-0.5 text-[11px] font-medium text-[#52525B] tabular-nums">
                    {imageCount || previewImages.length} found
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {previewImages.slice(0, 4).map((src, idx) => (
                    <BlurFade key={src} delay={idx * 0.06} className="overflow-hidden rounded-xl">
                      <div className="aspect-square overflow-hidden rounded-xl border border-[#18181B]/[0.07] bg-[#F3F1EC]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={src}
                          alt=""
                          loading="lazy"
                          className="size-full object-cover transition-transform duration-500 hover:scale-105"
                        />
                      </div>
                    </BlurFade>
                  ))}
                </div>
              </div>
            </BlurFade>
          )}
        </div>

        {/* RIGHT: Honest Analysis Task List + Progressive Brand Identity Reveal */}
        <div className="flex flex-col gap-3.5 lg:col-span-6">
          {/* Phase 1: Animated Analysis Activity */}
          <div className="relative overflow-hidden rounded-2xl border border-[#18181B]/[0.09] bg-white p-4 shadow-[0_1px_2px_rgba(24,24,27,0.03)] sm:p-5">
            {activeTask && (
              <BorderBeam size={110} duration={6.5} colorFrom="#EA5837" colorTo="#F4A261" />
            )}
            <div className="mb-3 flex items-center justify-between">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#71717A]">
                Live analysis
              </p>
              <span className="text-[11px] text-[#71717A]">
                {doneCount === items.length ? "Complete" : "In progress"}
              </span>
            </div>

            <AnimatedList>
              {items.map((item) => {
                const Icon = taskIcon(item.id);
                const isDone = item.status === "done";
                const isActive = item.status === "active";
                return (
                  <div
                    key={item.id}
                    className={`flex items-start gap-3 rounded-xl border px-3.5 py-2.5 transition-colors ${
                      isActive
                        ? "border-[#EA5837]/25 bg-[#FFF8F5]"
                        : isDone
                          ? "border-[#18181B]/[0.07] bg-[#FAF9F7]"
                          : "border-transparent bg-transparent opacity-55"
                    }`}
                  >
                    <span
                      className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-lg ${
                        isDone
                          ? "bg-[#18181B] text-white"
                          : isActive
                            ? "bg-[#FFF3EF] text-[#EA5837]"
                            : "bg-[#F3F1EC] text-[#71717A]"
                      }`}
                    >
                      {isDone ? (
                        <Check size={13} strokeWidth={2.6} />
                      ) : isActive ? (
                        <Loader2 size={13} className="animate-spin motion-reduce:animate-none" />
                      ) : (
                        <Icon size={13} />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-semibold leading-snug text-[#18181B]">
                        {item.label}
                      </p>
                      {item.detail ? (
                        <p className="mt-0.5 line-clamp-1 text-xs text-[#52525B]">
                          {item.detail}
                        </p>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </AnimatedList>
          </div>

          {/* Phase 2: Progressive Brand Identity Reveal (only renders real extracted signals) */}
          {hasBrandSignals && (
            <BlurFade delay={0.1}>
              <div className="rounded-2xl border border-[#18181B]/[0.09] bg-white p-4 shadow-[0_1px_2px_rgba(24,24,27,0.03)] sm:p-5">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#71717A]">
                    Brand identity captured
                  </p>
                  <span className="rounded-full bg-[#DCFCE7] px-2 py-0.5 text-[10px] font-semibold text-[#15803D]">
                    Verified from site
                  </span>
                </div>

                {/* Logo + Name + Typography row */}
                {(logoUrl || validFonts.length > 0 || validColours.length > 0) && (
                  <div className="flex flex-wrap items-center gap-4">
                    {logoUrl && (
                      <div className="flex h-11 items-center rounded-xl border border-[#18181B]/[0.08] bg-[#FAF9F7] px-3">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={logoUrl}
                          alt={businessName || "Brand logo"}
                          className="max-h-7 max-w-[110px] object-contain"
                        />
                      </div>
                    )}

                    {validColours.length > 0 && (
                      <div className="flex items-center gap-1.5">
                        {validColours.map((hex, idx) => (
                          <motion.div
                            key={hex}
                            initial={prefersReducedMotion ? false : { scale: 0.6, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            transition={{ delay: idx * 0.06, duration: 0.28 }}
                            className="flex flex-col items-center gap-1"
                            title={hex}
                          >
                            <span
                              className="size-8 rounded-lg border border-[#18181B]/12 shadow-xs"
                              style={{ backgroundColor: hex }}
                            />
                            <span className="font-mono text-[9px] uppercase text-[#71717A]">
                              {hex}
                            </span>
                          </motion.div>
                        ))}
                      </div>
                    )}

                    {validFonts.length > 0 && (
                      <div className="rounded-xl border border-[#18181B]/[0.08] bg-[#FAF9F7] px-3 py-1.5">
                        <p className="text-[10px] text-[#71717A]">Typography</p>
                        <p className="text-xs font-semibold text-[#18181B]">
                          Aa · {validFonts.join(" / ")}
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {shortDescription && (
                  <div className="mt-3.5 border-t border-[#18181B]/[0.06] pt-3">
                    <TypingAnimation
                      text={shortDescription}
                      className="text-[13px] leading-5 text-[#52525B]"
                    />
                  </div>
                )}

                {validOfferings.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {validOfferings.map((item) => (
                      <span
                        key={item}
                        className="rounded-full border border-[#18181B]/[0.08] bg-[#FAF9F7] px-2.5 py-1 text-[11px] font-medium text-[#18181B]"
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </BlurFade>
          )}
        </div>
      </div>
    </div>
  );
}
