"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Check, LoaderCircle } from "lucide-react";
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
 * Premium waiting shell: short header, discoveries/children, compact rotating
 * tip line, and a slim status + action bar. Keeps content above the fold.
 */
export function WaitingExperience({
  title,
  subtitle,
  estimate,
  statusTitle,
  statusDetail,
  progress = 45,
  tips = [],
  tipIntervalMs = 5600,
  done = false,
  failed = false,
  action,
  children,
  className,
}: {
  title: string;
  subtitle?: string;
  /** e.g. "Usually takes around 1–2 minutes" */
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
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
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
      <h1 className="text-[1.55rem] font-semibold tracking-[-0.045em] text-[#171716] sm:text-[1.85rem]">
        {title}
      </h1>
      {subtitle ? (
        <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#6c6962]">
          {subtitle}
        </p>
      ) : null}
      {estimate && !done && !failed ? (
        <p className="mt-1.5 text-xs font-medium text-[#9161b0]">{estimate}</p>
      ) : null}

      {/* Primary working content (discoveries / posts) */}
      {children ? <div className="mt-5 w-full">{children}</div> : null}

      {/* Slim progress + status */}
      <div className="mt-5 w-full overflow-hidden rounded-2xl border border-[#ebe6df] bg-white/90 shadow-[0_10px_28px_rgba(90,60,40,0.06)] backdrop-blur-sm">
        <div className="h-1 bg-[#f0ebe3]">
          <div
            className={cn(
              "h-full rounded-r-full transition-[width] duration-700 ease-out",
              failed ? "bg-[#d97757]" : done ? "bg-[#2f7046]" : "bg-[#f0a050]",
            )}
            style={{ width: `${safeProgress}%` }}
          />
        </div>
        <div className="flex items-start gap-3 px-3.5 py-3 text-left">
          <span
            className={cn(
              "mt-0.5 grid size-8 shrink-0 place-items-center rounded-xl",
              failed
                ? "bg-[#fff0eb] text-[#b53d20]"
                : done
                  ? "bg-[#eaf7ee] text-[#2f7046]"
                  : "bg-[#fff6eb] text-[#c27820]",
            )}
          >
            {done ? (
              <Check size={16} strokeWidth={2.5} />
            ) : failed ? (
              <span className="text-sm font-bold">!</span>
            ) : (
              <LoaderCircle size={16} className="animate-spin" />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-[#171716]">{statusTitle}</p>
            {statusDetail ? (
              <p className="mt-0.5 text-xs leading-5 text-[#6c6962]">
                {statusDetail}
              </p>
            ) : null}
          </div>
        </div>
        {action ? (
          <div className="border-t border-[#f0ebe3] px-3.5 py-3">{action}</div>
        ) : null}
      </div>

      {/* Compact rotating reassurance — one line, not a large tip card */}
      {tip && !done && !failed ? (
        <p
          key={tipLine(tip)}
          className="mt-4 max-w-md text-xs leading-5 text-[#8a8391] animate-[onboarding-fade-in_320ms_ease-out] motion-reduce:animate-none"
          aria-live="polite"
        >
          {tipLine(tip)}
        </p>
      ) : null}

      {!done && !failed ? (
        <p className="mt-2 text-[11px] text-[#a39aab]">
          Keep this tab open — we’ll update as we learn more.
        </p>
      ) : null}
    </div>
  );
}
