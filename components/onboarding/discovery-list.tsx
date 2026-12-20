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

const STEP_FADE_MS = 240;

/**
 * Focused discovery stage — shows only the current step, with a visual for
 * what the scanner is doing, then fades to the next found step.
 */
export function DiscoveryList({
  items,
  previewImages = [],
  className,
}: {
  items: DiscoveryItem[];
  previewImages?: string[];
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

  return (
    <div
      className={cn("mx-auto w-full max-w-md text-center", className)}
      aria-live="polite"
      aria-atomic="true"
    >
      <div
        className="flex items-center justify-center gap-1.5"
        aria-hidden="true"
      >
        {items.map((item) => (
          <span
            key={item.id}
            className={cn(
              "h-1.5 rounded-full transition-all duration-300 motion-reduce:transition-none",
              item.id === shownItem.id
                ? "w-5 bg-[#171716]"
                : item.status === "done"
                  ? "w-1.5 bg-[#246b45]"
                  : "w-1.5 bg-[#ded8cf]",
            )}
          />
        ))}
      </div>

      <div
        key={shownItem.id}
        className={cn(
          "relative mt-3 overflow-hidden rounded-3xl border border-[#e7e2da] bg-white/90 px-4 pb-4 pt-4 shadow-[0_14px_36px_rgba(23,23,22,0.06)] backdrop-blur-sm",
          exiting
            ? "animate-[onboarding-scan-step-out_240ms_ease-in_both]"
            : "animate-[onboarding-scan-step-in_320ms_ease-out_both]",
          "motion-reduce:animate-none",
        )}
      >
        <ScanStepVisual item={shownItem} previewImages={previewImages} />

        <div className="mt-3 flex items-center justify-center gap-2.5 text-left">
          <DiscoveryStepIcon id={shownItem.id} done={shownItem.status === "done"} />
          <div className="min-w-0">
            <p className="text-sm font-semibold leading-5 text-[#2a2430]">
              {shownItem.label}
            </p>
            {shownItem.detail ? (
              <p className="mt-0.5 truncate text-xs leading-5 text-[#6c6962]">
                {shownItem.detail}
              </p>
            ) : null}
          </div>
        </div>
      </div>

      <p className="mt-2 text-[11px] font-medium text-[#8a8391]">
        Step {Math.max(1, shownIndex + 1)} of {items.length}
        {doneCount ? ` · ${doneCount} found` : ""}
      </p>
    </div>
  );
}
