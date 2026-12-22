"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

export type WaitingTip = {
  title: string;
  body: string;
  visual?: ReactNode;
};

/** Compact one-line tip (title used when body empty). */
export function tipLine(tip: WaitingTip) {
  return tip.body?.trim() || tip.title;
}

/**
 * Editorial waiting shell: keeps focus on live discoveries and rotating
 * BrandForge tips instead of a generic loading spinner.
 */
export function WaitingExperience({
  title,
  subtitle,
  estimate,
  statusTitle,
  statusDetail,
  progress = 45,
  tips = [],
  tipIntervalMs = 5_800,
  done = false,
  failed = false,
  action,
  children,
  className,
}: {
  title: string;
  subtitle?: string;
  /** Optional calm time note */
  estimate?: string;
  statusTitle: string;
  statusDetail?: string;
  progress?: number;
  tips?: WaitingTip[];
  tipIntervalMs?: number;
  done?: boolean;
  failed?: boolean;
  action?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  const [tipIndex, setTipIndex] = useState(0);
  const safeProgress = Math.max(4, Math.min(100, progress));

  useEffect(() => {
    if (tips.length <= 1 || done || failed) return;
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (reduced) return;
    const timer = window.setInterval(() => {
      setTipIndex((current) => (current + 1) % tips.length);
    }, tipIntervalMs);
    return () => window.clearInterval(timer);
  }, [done, failed, tipIntervalMs, tips.length]);

  const tip = tips[tipIndex] ?? tips[0];

  return (
    <div
      className={cn(
        "relative mx-auto flex w-full max-w-lg flex-col items-center text-center",
        className,
      )}
    >
      <h1 className="text-[1.45rem] font-semibold tracking-[-0.03em] text-[#18181B] sm:text-[1.75rem]">
        {title}
      </h1>
      {subtitle ? (
        <p className="mx-auto mt-1.5 max-w-md text-sm leading-6 text-[#52525B]">
          {subtitle}
        </p>
      ) : null}

      {/* Primary editorial stage (step visuals & discoveries) */}
      {children ? <div className="mt-5 w-full">{children}</div> : null}

      {/* Rotating BrandForge tip card while working — keeps attention on value, not a spinner */}
      {tip && !done && !failed ? (
        <div
          className="mt-4 w-full overflow-hidden rounded-2xl border border-[#18181B]/[0.09] bg-[#FFFFFF] text-left"
          aria-live="polite"
        >
          {/* Whisper-thin hairline progress at the top edge */}
          <div className="h-[2px] w-full bg-[#F3F1EC]">
            <div
              className="h-full bg-[#EA5837] transition-[width] duration-700 ease-out"
              style={{ width: `${safeProgress}%` }}
            />
          </div>

          <div className="px-5 py-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-[#71717A]">
                Tip {tipIndex + 1} of {tips.length}
              </span>
              {tips.length > 1 ? (
                <div className="flex items-center gap-1.5">
                  {tips.map((entry, idx) => (
                    <button
                      key={entry.title}
                      type="button"
                      onClick={() => setTipIndex(idx)}
                      aria-label={`Show tip ${idx + 1}`}
                      className={cn(
                        "h-1.5 rounded-full transition-all duration-300",
                        idx === tipIndex
                          ? "w-4 bg-[#EA5837]"
                          : "w-1.5 bg-[#18181B]/15 hover:bg-[#18181B]/30",
                      )}
                    />
                  ))}
                </div>
              ) : null}
            </div>

            <div
              key={`${tipIndex}-${tip.title}`}
              className="mt-2 animate-[onboarding-tip-in_300ms_ease-out] motion-reduce:animate-none"
            >
              {tip.title && tip.body ? (
                <>
                  <p className="text-[13px] font-semibold leading-5 text-[#18181B]">
                    {tip.title}
                  </p>
                  <p className="mt-1 text-xs leading-5 text-[#52525B]">
                    {tip.body}
                  </p>
                </>
              ) : (
                <p className="text-xs leading-5 text-[#52525B]">
                  {tipLine(tip)}
                </p>
              )}
            </div>
          </div>

          {action ? (
            <div className="border-t border-[#18181B]/[0.07] px-5 py-3">
              {action}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Quiet completion or failure state */}
      {done || failed ? (
        <div className="mt-4 w-full overflow-hidden rounded-2xl border border-[#18181B]/[0.09] bg-[#FFFFFF]">
          <div className="h-[2px] w-full bg-[#F3F1EC]">
            <div
              className={cn(
                "h-full transition-[width] duration-700 ease-out",
                failed ? "bg-[#C84B28]" : "bg-[#246B45]",
              )}
              style={{ width: `${safeProgress}%` }}
            />
          </div>
          <div className="flex items-start gap-3 px-4 py-3.5 text-left">
            <span
              className={cn(
                "mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg",
                failed
                  ? "bg-[#FFF0EB] text-[#B53D20]"
                  : "bg-[#EAF6EE] text-[#246B45]",
              )}
            >
              {done ? (
                <Check size={14} strokeWidth={2.5} />
              ) : (
                <span className="text-xs font-bold">!</span>
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-[#18181B]">
                {statusTitle}
              </p>
              {statusDetail ? (
                <p className="mt-0.5 text-xs leading-5 text-[#52525B]">
                  {statusDetail}
                </p>
              ) : null}
            </div>
          </div>
          {action ? (
            <div className="border-t border-[#18181B]/[0.07] px-4 py-3">
              {action}
            </div>
          ) : null}
        </div>
      ) : (
        /* Whisper-quiet single-line status caption without a loud spinner */
        <p className="mt-3 flex items-center justify-center gap-2 text-xs text-[#71717A]">
          <span
            className="size-1.5 rounded-full bg-[#EA5837] animate-pulse motion-reduce:animate-none"
            aria-hidden="true"
          />
          <span>{statusTitle}</span>
          {estimate ? (
            <span className="text-[#71717A]/70">· {estimate}</span>
          ) : null}
        </p>
      )}
    </div>
  );
}
