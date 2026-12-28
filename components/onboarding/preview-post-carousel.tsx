"use client";

import { useEffect, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight } from "@phosphor-icons/react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

export type CarouselSlide = {
  id: string;
  purpose: string;
  whyText: string;
  sourceText: string;
  card: ReactNode;
};

/**
 * Motion-powered swipeable / keyboard-accessible carousel for onboarding preview posts.
 * Shows one focused post at a time with smooth directional transitions and quick switcher tabs.
 */
export function PreviewPostCarousel({
  slides,
}: {
  slides: CarouselSlide[];
}) {
  const prefersReducedMotion = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [touchStartX, setTouchStartX] = useState<number | null>(null);

  const safeIndex = Math.min(index, Math.max(0, slides.length - 1));
  const canPrev = safeIndex > 0;
  const canNext = safeIndex < slides.length - 1;

  const goTo = (nextIdx: number) => {
    const clamped = Math.max(0, Math.min(slides.length - 1, nextIdx));
    setDirection(clamped >= safeIndex ? 1 : -1);
    setIndex(clamped);
  };
  const goPrev = () => goTo(safeIndex - 1);
  const goNext = () => goTo(safeIndex + 1);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (e.key === "ArrowRight" && safeIndex < slides.length - 1) {
        setDirection(1);
        setIndex((i) => Math.min(slides.length - 1, i + 1));
      } else if (e.key === "ArrowLeft" && safeIndex > 0) {
        setDirection(-1);
        setIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [safeIndex, slides.length]);

  if (!slides.length) return null;

  const current = slides[safeIndex];

  return (
    <div
      className="mx-auto w-full max-w-[440px]"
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
      {/* Top navigation bar: Post X of N + Purpose Pill + Previous / Next */}
      {slides.length > 1 ? (
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-[#18181B] tabular-nums">
              Post {safeIndex + 1} of {slides.length}
            </span>
            {current.purpose ? (
              <span className="hidden rounded-full border border-[#18181B]/[0.08] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#52525B] sm:inline-block">
                {current.purpose}
              </span>
            ) : null}
          </div>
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

      {/* Focused single-post stage with Motion spring transition */}
      <div className="relative mx-auto w-full max-w-[370px] overflow-hidden">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={current.id}
            initial={
              prefersReducedMotion
                ? false
                : { opacity: 0, x: direction * 24, scale: 0.985 }
            }
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={
              prefersReducedMotion
                ? undefined
                : { opacity: 0, x: direction * -24, scale: 0.985 }
            }
            transition={{
              duration: 0.28,
              ease: [0.16, 1, 0.3, 1],
            }}
          >
            {current.card}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Quick post switcher pills below */}
      {slides.length > 1 ? (
        <div className="mt-4 flex items-center justify-center gap-2">
          {slides.map((slide, i) => (
            <button
              key={slide.id}
              type="button"
              onClick={() => goTo(i)}
              aria-label={`View post ${i + 1}`}
              className={
                i === safeIndex
                  ? "h-1.5 w-7 rounded-full bg-[#EA5837] transition-all"
                  : "size-1.5 rounded-full bg-[#18181B]/15 transition-all hover:bg-[#18181B]/35"
              }
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}
