"use client";

import { useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight } from "@phosphor-icons/react";

export type CarouselSlide = {
  id: string;
  purpose: string;
  whyText: string;
  sourceText: string;
  card: ReactNode;
};

/**
 * Single-screen swipeable / clickable carousel for onboarding preview posts.
 * Shows one focused post at a time with Previous / Next controls and dot
 * indicators so all 3 posts fit cleanly without endless vertical scrolling.
 */
export function PreviewPostCarousel({
  slides,
}: {
  slides: CarouselSlide[];
}) {
  const [index, setIndex] = useState(0);
  const [touchStartX, setTouchStartX] = useState<number | null>(null);

  if (!slides.length) return null;

  const safeIndex = Math.min(index, slides.length - 1);
  const current = slides[safeIndex];
  const canPrev = safeIndex > 0;
  const canNext = safeIndex < slides.length - 1;

  const goPrev = () => setIndex((i) => Math.max(0, i - 1));
  const goNext = () => setIndex((i) => Math.min(slides.length - 1, i + 1));

  return (
    <div
      className="mx-auto w-full max-w-3xl"
      onTouchStart={(e) => setTouchStartX(e.touches[0]?.clientX ?? null)}
      onTouchEnd={(e) => {
        if (touchStartX === null) return;
        const endX = e.changedTouches[0]?.clientX ?? touchStartX;
        const delta = endX - touchStartX;
        setTouchStartX(null);
        if (delta < -45 && canNext) goNext();
        else if (delta > 45 && canPrev) goPrev();
      }}
    >
      {/* Top navigation bar: Post X of N + Previous / Next */}
      {slides.length > 1 ? (
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-[#71717A] tabular-nums">
              Post {safeIndex + 1} of {slides.length}
            </span>
            <span className="text-[#18181B]/20">·</span>
            <span className="text-xs font-medium text-[#EA5837]">
              {current.purpose}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={goPrev}
              disabled={!canPrev}
              aria-label="Previous post"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#18181B]/[0.1] bg-white px-3 text-xs font-medium text-[#18181B] transition hover:bg-[#F3F1EC] disabled:cursor-not-allowed disabled:opacity-35"
            >
              <ArrowLeft size={14} weight="bold" aria-hidden="true" />
              <span className="hidden sm:inline">Previous</span>
            </button>
            <button
              type="button"
              onClick={goNext}
              disabled={!canNext}
              aria-label="Next post"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#18181B] px-3.5 text-xs font-medium text-white transition hover:bg-black disabled:cursor-not-allowed disabled:opacity-35"
            >
              <span>Next post</span>
              <ArrowRight size={14} weight="bold" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}

      {/* Focused single-post stage: post mockup + editorial rationale side by side on desktop */}
      <div
        key={current.id}
        className="grid items-center gap-5 animate-[scan-reveal-in_280ms_ease-out] motion-reduce:animate-none md:grid-cols-[minmax(0,340px)_minmax(0,1fr)]"
      >
        <div className="mx-auto w-full max-w-[340px]">{current.card}</div>

        <div className="flex flex-col gap-3 rounded-2xl border border-[#18181B]/[0.09] bg-white p-5 text-left shadow-[0_1px_2px_rgba(24,24,27,0.03)]">
          <p className="text-[12px] font-medium text-[#EA5837]">
            {current.purpose}
          </p>
          <p className="text-sm font-semibold text-[#18181B]">
            Why this post works
          </p>
          <p className="text-sm leading-6 text-[#52525B]">{current.whyText}</p>
          <p className="border-t border-[#18181B]/[0.07] pt-3 text-xs text-[#71717A]">
            {current.sourceText}
          </p>

          {slides.length > 1 ? (
            <div className="mt-2 flex items-center justify-between pt-1">
              <div className="flex items-center gap-1.5">
                {slides.map((slide, i) => (
                  <button
                    key={slide.id}
                    type="button"
                    onClick={() => setIndex(i)}
                    aria-label={`View post ${i + 1}`}
                    className={
                      i === safeIndex
                        ? "h-1.5 w-6 rounded-full bg-[#EA5837] transition-all"
                        : "size-1.5 rounded-full bg-[#18181B]/15 transition-all hover:bg-[#18181B]/35"
                    }
                  />
                ))}
              </div>
              {canNext ? (
                <button
                  type="button"
                  onClick={goNext}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#18181B] transition hover:text-[#EA5837]"
                >
                  Swipe to next <ArrowRight size={13} weight="bold" />
                </button>
              ) : (
                <span className="text-xs font-medium text-[#15803D]">
                  All {slides.length} reviewed
                </span>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
