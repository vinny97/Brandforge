"use client";

import { useEffect, useState } from "react";
import {
  DiscoveryStepIcon,
  ScanStepVisual,
} from "@/components/onboarding/scan-step-visuals";
import { cn } from "@/lib/utils";

export type DiscoveryItem = {
  id: string;
  label: string;
  detail?: string | null;
  status: "pending" | "active" | "done";
};

const STEP_FADE_MS = 220;

const STEP_NOTES: Record<string, { eyebrow: string; body: string }> = {
  business: {
    eyebrow: "Grounded in your real story",
    body: "Posts written from your actual website copy convert far better than generic AI templates.",
  },
  style: {
    eyebrow: "Consistent look, zero design effort",
    body: "We lock in your palette and voice once so every Instagram post and TikTok slideshow feels unmistakably yours.",
  },
  offerings: {
    eyebrow: "Sell without sounding salesy",
    body: "The strongest feeds mix helpful stories and behind-the-scenes moments with clear product spotlights.",
  },
  images: {
    eyebrow: "Real photos outperform stock",
    body: "People scroll past stock photography in under a second — we prioritise your real products and workspace.",
  },
};

/**
 * Editorial discovery stage — shows one focused step at a time with a distinct
 * visual and contextual tip for each scan phase, transitioning smoothly as new
 * details are found.
 */
export function DiscoveryList({
  items,
  previewImages = [],
  websiteHost,
  className,
}: {
  items: DiscoveryItem[];
  previewImages?: string[];
  websiteHost?: string | null;
  className?: string;
}) {
  const active = items.find((item) => item.status === "active");
  const done = items.filter((item) => item.status === "done");
  const target =
    active ??
    done[done.length - 1] ??
    items.find((item) => item.status !== "pending") ??
    items[0];
  const targetId = target?.id;

  const [shownId, setShownId] = useState<string | undefined>(targetId);
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    if (!targetId || targetId === shownId) return;
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (reduced) {
      const timer = window.setTimeout(() => {
        setShownId(targetId);
        setExiting(false);
      }, 0);
      return () => window.clearTimeout(timer);
    }
    const fadeTimer = window.setTimeout(() => setExiting(true), 0);
    const swapTimer = window.setTimeout(() => {
      setShownId(targetId);
      setExiting(false);
    }, STEP_FADE_MS);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(swapTimer);
    };
  }, [shownId, targetId]);

  if (!target) return null;

  const shownItem = items.find((item) => item.id === shownId) ?? target;
  const shownIndex = items.findIndex((item) => item.id === shownItem.id);
  const doneCount = items.filter((item) => item.status === "done").length;
  const stepNote = STEP_NOTES[shownItem.id];

  return (
    <div
      className={cn("mx-auto w-full max-w-lg text-center", className)}
      aria-live="polite"
      aria-atomic="true"
    >
      {/* Segmented step bar + quiet tabular counter */}
      <div className="mb-3 flex items-center justify-between gap-3 px-0.5">
        <div className="flex flex-1 items-center gap-1.5" aria-hidden="true">
          {items.map((item) => (
            <span
              key={item.id}
              className={cn(
                "h-1 flex-1 rounded-full transition-colors duration-300 motion-reduce:transition-none",
                item.id === shownItem.id
                  ? "bg-[#EA5837]"
                  : item.status === "done"
                    ? "bg-[#246B45]"
                    : "bg-[#18181B]/[0.09]",
              )}
            />
          ))}
        </div>
        <p className="shrink-0 text-[11px] font-medium tabular-nums text-[#71717A]">
          Step {Math.max(1, shownIndex + 1)} of {items.length}
          {doneCount ? ` · ${doneCount} found` : ""}
        </p>
      </div>

      {/* Main editorial stage card */}
      <div
        key={shownItem.id}
        className={cn(
          "overflow-hidden rounded-2xl border border-[#18181B]/[0.09] bg-[#FFFFFF]",
          exiting
            ? "animate-[onboarding-scan-step-out_220ms_ease-in_both]"
            : "animate-[onboarding-scan-step-in_320ms_ease-out_both]",
          "motion-reduce:animate-none",
        )}
      >
        {/* Visual showcase inset */}
        <div className="bg-[#FAF9F7] px-5 pb-4 pt-5">
          <ScanStepVisual
            item={shownItem}
            previewImages={previewImages}
            websiteHost={websiteHost}
          />
        </div>

        {/* Current step summary */}
        <div className="flex items-center gap-3 border-t border-[#18181B]/[0.07] px-5 py-3.5 text-left">
          <DiscoveryStepIcon
            id={shownItem.id}
            done={shownItem.status === "done"}
          />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold leading-5 text-[#18181B]">
              {shownItem.label}
            </p>
            {shownItem.detail ? (
              <p className="mt-0.5 truncate text-xs leading-5 text-[#52525B]">
                {shownItem.detail}
              </p>
            ) : null}
          </div>
        </div>

        {/* Step-paired editorial tip */}
        {stepNote ? (
          <div className="border-t border-[#18181B]/[0.07] bg-[#F3F1EC]/55 px-5 py-3 text-left">
            <p className="text-[11px] font-medium text-[#EA5837]">
              {stepNote.eyebrow}
            </p>
            <p className="mt-0.5 text-xs leading-5 text-[#52525B]">
              {stepNote.body}
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
