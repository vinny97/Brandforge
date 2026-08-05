"use client";

import { useEffect, useState, type ReactNode } from "react";
import { LoaderCircle, Sparkles } from "lucide-react";

export type WaitingTip = {
  title: string;
  body: string;
  visual?: ReactNode;
};

const defaultTips: WaitingTip[] = [
  {
    title: "Consistency beats intensity",
    body: "Brands that post regularly see far more engagement than those that only post in bursts.",
  },
  {
    title: "Your photos beat stock every time",
    body: "Real products, places and people build trust. Stock images feel generic and forgettable.",
  },
  {
    title: "One idea, many channels",
    body: "A single offer can become a Reel, a carousel, a short post and a story — without rewriting from scratch.",
  },
  {
    title: "Approval stays with you",
    body: "BrandForge prepares the week. You decide what goes live, what needs a tweak, and what can wait.",
  },
  {
    title: "Voice compounds",
    body: "When every post sounds like the same brand, people recognise you faster — even in a crowded feed.",
  },
];

/**
 * Focused waiting UI inspired by modern onboarding flows:
 * soft background, rotating tips, bottom status card while work runs.
 */
export function WaitingExperience({
  eyebrow = "Working in the background",
  title,
  subtitle,
  statusTitle,
  statusDetail,
  progress = 45,
  tips = defaultTips,
  tipIntervalMs = 5200,
  done = false,
  failed = false,
  action,
  children,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  statusTitle: string;
  statusDetail?: string;
  /** 0–100 visual progress (soft, not a hard promise). */
  progress?: number;
  tips?: WaitingTip[];
  tipIntervalMs?: number;
  done?: boolean;
  failed?: boolean;
  action?: ReactNode;
  children?: ReactNode;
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
    <div className="relative flex min-h-[min(78dvh,720px)] flex-1 flex-col overflow-hidden">
      {/* Soft atmospheric background */}
      <div
        className="pointer-events-none absolute inset-0 -z-10"
        aria-hidden="true"
      >
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_60%_at_50%_0%,#fff0e6_0%,#faf9f5_45%,#f3efe8_100%)]" />
        <div className="absolute -left-20 top-10 h-72 w-72 rounded-full bg-[#ffd5c0]/35 blur-3xl" />
        <div className="absolute -right-16 bottom-20 h-80 w-80 rounded-full bg-[#e8d5f5]/30 blur-3xl" />
        <div className="absolute left-1/2 top-1/3 h-48 w-48 -translate-x-1/2 rounded-full bg-[#ffe8a8]/25 blur-3xl" />
      </div>

      <div className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-1 py-4 text-center">
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#9161b0]">
          {eyebrow}
        </p>
        <h1 className="mt-2 text-[1.85rem] font-semibold tracking-[-0.04em] text-[#171716] sm:text-4xl">
          {title}
        </h1>
        {subtitle ? (
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#6c6962]">
            {subtitle}
          </p>
        ) : null}

        {/* Tip / educational panel */}
        <div
          key={tip?.title}
          className="mx-auto mt-8 w-full max-w-md rounded-[1.5rem] border border-white/70 bg-white/80 p-6 shadow-[0_20px_50px_rgba(90,60,40,0.08)] backdrop-blur-sm transition-opacity"
          aria-live="polite"
        >
          <div className="mx-auto mb-4 grid size-12 place-items-center rounded-2xl bg-[#fff0eb] text-[#ff5c35]">
            {tip?.visual ?? <Sparkles size={22} />}
          </div>
          <h2 className="text-lg font-semibold tracking-[-0.03em] text-[#171716]">
            {tip?.title}
          </h2>
          <p className="mt-2 text-sm leading-6 text-[#6c6962]">{tip?.body}</p>
          {tips.length > 1 && !done && !failed ? (
            <div className="mt-5 flex justify-center gap-1.5">
              {tips.map((item, index) => (
                <span
                  key={item.title}
                  className={`h-1.5 rounded-full transition-all ${
                    index === tipIndex
                      ? "w-5 bg-[#ff5c35]"
                      : "w-1.5 bg-[#e5e0d8]"
                  }`}
                />
              ))}
            </div>
          ) : null}
        </div>

        {children}

        {/* Bottom status card */}
        <div className="mx-auto mt-8 w-full max-w-md overflow-hidden rounded-2xl border border-[#ebe6df] bg-white shadow-[0_12px_40px_rgba(90,60,40,0.07)]">
          <div className="h-1 bg-[#f0ebe3]">
            <div
              className={`h-full rounded-r-full transition-[width] duration-700 ease-out ${
                failed ? "bg-[#d97757]" : done ? "bg-[#2f7046]" : "bg-[#f0a050]"
              }`}
              style={{ width: `${safeProgress}%` }}
            />
          </div>
          <div className="flex items-start gap-3 px-4 py-3.5 text-left">
            <span
              className={`mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl ${
                failed
                  ? "bg-[#fff0eb] text-[#b53d20]"
                  : done
                    ? "bg-[#eaf7ee] text-[#2f7046]"
                    : "bg-[#fff6eb] text-[#c27820]"
              }`}
            >
              {done || failed ? (
                <Sparkles size={18} />
              ) : (
                <LoaderCircle size={18} className="animate-spin" />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-[#171716]">
                {statusTitle}
              </p>
              {statusDetail ? (
                <p className="mt-0.5 text-xs leading-5 text-[#6c6962]">
                  {statusDetail}
                </p>
              ) : null}
            </div>
          </div>
          {action ? (
            <div className="border-t border-[#f0ebe3] px-4 py-3">{action}</div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
