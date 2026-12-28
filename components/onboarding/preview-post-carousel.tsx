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
      className="mx-auto w-full max-w-md"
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
        <div className="mb-3.5 flex items-center justify-between gap-3">
          <span className="text-xs font-medium text-[#71717A] tabular-nums">
            Post {safeIndex + 1} of {slides.length}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={goPrev}
              disabled={!canPrev}
              aria-label="Previous post"
              className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-[#18181B]/[0.1] bg-white px-3 text-xs font-medium text-[#18181B] transition hover:bg-[#F3F1EC] disabled:cursor-not-allowed disabled:opacity-35"
            >
              <ArrowLeft size={13} weight="bold" aria-hidden="true" />
              <span className="hidden sm:inline">Previous</span>
            </button>
            <button
              type="button"
              onClick={goNext}
              disabled={!canNext}
              aria-label="Next post"
              className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-[#18181B] px-3.5 text-xs font-medium text-white transition hover:bg-black disabled:cursor-not-allowed disabled:opacity-35"
            >
              <span>Next post</span>
              <ArrowRight size={13} weight="bold" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}

      {/* Focused single-post stage: post mockup centered as the hero */}
      <div
        key={current.id}
        className="mx-auto w-full max-w-[360px] animate-[scan-reveal-in_280ms_ease-out] motion-reduce:animate-none"
      >
        {current.card}
      </div>

      {/* Clean dot switcher below */}
      {slides.length > 1 ? (
        <div className="mt-4 flex items-center justify-center gap-2">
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
      ) : null}
    </div>
  );
}
