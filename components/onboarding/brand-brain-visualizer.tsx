"use client";

import { useEffect, useState } from "react";
import { Check, Cpu, Globe, Palette, SlidersHorizontal } from "lucide-react";

const STAGES = [
  {
    eyebrow: "Signal Fusion · 3 Sources",
    title: "Combining your business data",
    subtitle:
      "Merging website facts, real visuals, and your goals into one brand model.",
  },
  {
    eyebrow: "Brand Brain · Calibration",
    title: "Building your Brand Brain",
    subtitle:
      "Locking in your tone of voice, local context, and high-converting angles.",
  },
  {
    eyebrow: "Intelligence Engine · QA",
    title: "Scoring visual fit & clarity",
    subtitle:
      "Checking contrast, typography, and brand consistency before reveal.",
  },
] as const;

const CALIBRATION_ROWS = [
  { label: "Website offerings & positioning", tag: "Synced", delay: 0 },
  { label: "Visual palette & real photography", tag: "Matched", delay: 140 },
  { label: "Local & seasonal intelligence", tag: "Active", delay: 280 },
  { label: "Audience hooks & conversion CTA", tag: "Calibrated", delay: 420 },
] as const;

/**
 * Compact 1.5s animated micro-beat shown right after each onboarding answer
 * so the user feels their choice snapping into the Brand Brain in real time.
 */
export function BrandBrainMicroBeat({
  label,
  value,
  stepNumber,
  totalSteps,
}: {
  label: string;
  value: string;
  stepNumber: number;
  totalSteps: number;
}) {
  return (
    <div className="mx-auto w-full max-w-xl animate-[scan-reveal-in_240ms_ease-out] motion-reduce:animate-none">
      <div className="relative overflow-hidden rounded-2xl border border-[#18181B]/[0.09] bg-white p-7 text-center shadow-[0_2px_12px_rgba(24,24,27,0.04)]">
        {/* Subtle top scan beam */}
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#EA5837] to-transparent opacity-80"
          aria-hidden="true"
        />

        {/* Animated 3-node micro convergence SVG */}
        <div className="mx-auto flex justify-center" aria-hidden="true">
          <svg viewBox="0 0 260 64" className="h-14 w-64">
            <path
              id="micro-left"
              d="M 22 32 C 62 32, 82 32, 114 32"
              fill="none"
              stroke="#E4E4E7"
              strokeWidth="1.5"
              strokeDasharray="3 3"
            />
            <path
              id="micro-right"
              d="M 238 32 C 198 32, 178 32, 146 32"
              fill="none"
              stroke="#E4E4E7"
              strokeWidth="1.5"
              strokeDasharray="3 3"
            />
            <circle r="3.5" fill="#EA5837">
              <animateMotion dur="1.1s" repeatCount="indefinite">
                <mpath href="#micro-left" />
              </animateMotion>
            </circle>
            <circle r="3.5" fill="#18181B">
              <animateMotion dur="1.1s" repeatCount="indefinite">
                <mpath href="#micro-right" />
              </animateMotion>
            </circle>
            <circle cx="22" cy="32" r="6" fill="#FAF9F7" stroke="#D4D4D8" strokeWidth="1.5" />
            <circle cx="238" cy="32" r="6" fill="#FAF9F7" stroke="#D4D4D8" strokeWidth="1.5" />
            <circle cx="130" cy="32" r="18" fill="#FFF3EF" stroke="#EA5837" strokeWidth="1.5">
              <animate attributeName="r" values="16;19;16" dur="1.2s" repeatCount="indefinite" />
            </circle>
            <circle cx="130" cy="32" r="7" fill="#EA5837" />
          </svg>
        </div>

        <p className="mt-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#EA5837]">
          Brand Brain updated · {stepNumber} of {totalSteps}
        </p>
        <p className="mt-1.5 font-serif text-2xl font-normal tracking-[-0.02em] text-[#18181B]">
          {label}
        </p>
        <div className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-[#18181B]/[0.09] bg-[#FAF9F7] px-3.5 py-1 text-xs font-semibold text-[#18181B]">
          <Check size={12} className="text-[#15803D]" strokeWidth={3} />
          <span>{value}</span>
        </div>
      </div>
    </div>
  );
}

/**
 * High-tech animated 3-stage Brand Brain synthesis card shown only if the user
 * finishes all 5 questions while final polish completes in the background.
 */
export function BrandBrainVisualizer({
  ready,
  brandName,
  primaryColour = "#18181B",
  accentColour = "#EA5837",
}: {
  ready: boolean;
  brandName?: string | null;
  primaryColour?: string | null;
  accentColour?: string | null;
}) {
  const [stageIndex, setStageIndex] = useState(0);

  useEffect(() => {
    if (ready) return;
    const timer = window.setInterval(() => {
      setStageIndex((prev) => (prev + 1) % STAGES.length);
    }, 4200);
    return () => window.clearInterval(timer);
  }, [ready]);

  const stage = STAGES[stageIndex];
  const safeAccent = accentColour || "#EA5837";
  const safePrimary = primaryColour || "#18181B";

  return (
    <div className="text-center">
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#EA5837]">
        {ready ? "Brand Brain Ready" : stage.eyebrow}
      </p>
      <h1 className="mt-1.5 font-serif text-[clamp(1.75rem,3.2vw,2.3rem)] font-normal leading-[1.1] tracking-[-0.02em] text-[#18181B]">
        {ready ? "Your Brand Brain is ready" : stage.title}
      </h1>
      <p className="mx-auto mt-1.5 max-w-md text-sm leading-6 text-[#52525B]">
        {ready
          ? `Opening your tailored posts for ${brandName || "your business"}…`
          : stage.subtitle}
      </p>

      {/* Animated stage viewport */}
      <div
        key={ready ? "ready" : stageIndex}
        className="mt-5 rounded-xl border border-[#18181B]/[0.08] bg-[#FAF9F7] p-4 animate-[scan-reveal-in_300ms_ease-out] motion-reduce:animate-none"
      >
        {stageIndex === 0 || ready ? (
          /* Stage 0: 3-source data fusion neural diagram */
          <div className="relative mx-auto max-w-md">
            <div className="grid grid-cols-3 gap-2 text-left">
              <div className="rounded-lg border border-[#18181B]/[0.08] bg-white px-2.5 py-2">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#18181B]">
                  <Globe size={12} className="text-[#EA5837]" />
                  <span>Website</span>
                </div>
                <p className="mt-0.5 text-[10px] text-[#71717A]">
                  Offers & facts
                </p>
              </div>
              <div className="rounded-lg border border-[#18181B]/[0.08] bg-white px-2.5 py-2">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#18181B]">
                  <Palette size={12} className="text-[#EA5837]" />
                  <span>Visuals</span>
                </div>
                <p className="mt-0.5 text-[10px] text-[#71717A]">
                  Photos & palette
                </p>
              </div>
              <div className="rounded-lg border border-[#18181B]/[0.08] bg-white px-2.5 py-2">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#18181B]">
                  <SlidersHorizontal size={12} className="text-[#EA5837]" />
                  <span>Goals</span>
                </div>
                <p className="mt-0.5 text-[10px] text-[#71717A]">
                  Voice & timing
                </p>
              </div>
            </div>

            <svg viewBox="0 0 360 88" className="mx-auto mt-1 h-20 w-full" aria-hidden="true">
              <path
                id="path-web"
                d="M 58 6 C 58 46, 180 28, 180 62"
                fill="none"
                stroke="#D4D4D8"
                strokeWidth="1.5"
              />
              <path
                id="path-vis"
                d="M 180 6 L 180 62"
                fill="none"
                stroke="#D4D4D8"
                strokeWidth="1.5"
              />
              <path
                id="path-goal"
                d="M 302 6 C 302 46, 180 28, 180 62"
                fill="none"
                stroke="#D4D4D8"
                strokeWidth="1.5"
              />
              {!ready ? (
                <>
                  <circle r="3.5" fill={safeAccent}>
                    <animateMotion dur="1.7s" repeatCount="indefinite">
                      <mpath href="#path-web" />
                    </animateMotion>
                  </circle>
                  <circle r="3.5" fill={safePrimary}>
                    <animateMotion dur="1.4s" begin="0.3s" repeatCount="indefinite">
                      <mpath href="#path-vis" />
                    </animateMotion>
                  </circle>
                  <circle r="3.5" fill={safeAccent}>
                    <animateMotion dur="1.7s" begin="0.6s" repeatCount="indefinite">
                      <mpath href="#path-goal" />
                    </animateMotion>
                  </circle>
                </>
              ) : null}
              <circle
                cx="180"
                cy="64"
                r="20"
                fill={ready ? "#ECFDF5" : "#FFF3EF"}
                stroke={ready ? "#15803D" : safeAccent}
                strokeWidth="1.5"
              />
            </svg>

            <div className="-mt-9 flex justify-center">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-[#18181B]/[0.1] bg-white px-3.5 py-1 text-xs font-semibold text-[#18181B] shadow-sm">
                {ready ? (
                  <Check size={13} className="text-[#15803D]" strokeWidth={3} />
                ) : (
                  <Cpu size={13} className="text-[#EA5837]" />
                )}
                <span>{brandName || "Brand"} Brain Core</span>
              </div>
            </div>
          </div>
        ) : stageIndex === 1 ? (
          /* Stage 1: Live intelligence calibration rows */
          <div className="space-y-2 text-left">
            {CALIBRATION_ROWS.map((row) => (
              <div
                key={row.label}
                className="flex items-center justify-between rounded-lg border border-[#18181B]/[0.07] bg-white px-3 py-2 text-xs animate-[scan-reveal-in_300ms_ease-out_both]"
                style={{ animationDelay: `${row.delay}ms` }}
              >
                <span className="flex items-center gap-2 font-medium text-[#18181B]">
                  <span className="grid size-4 place-items-center rounded-full bg-[#ECFDF5] text-[#15803D]">
                    <Check size={10} strokeWidth={3} />
                  </span>
                  {row.label}
                </span>
                <span className="rounded-md bg-[#FAF9F7] px-2 py-0.5 text-[10.5px] font-semibold text-[#EA5837]">
                  {row.tag}
                </span>
              </div>
            ))}
          </div>
        ) : (
          /* Stage 2: High-tech composition & brand-fit check */
          <div className="grid grid-cols-3 gap-2.5">
            {["Hero Ad", "Editorial", "Spotlight"].map((label, idx) => (
              <div
                key={label}
                className="relative overflow-hidden rounded-xl border border-[#18181B]/[0.09] bg-white p-2.5 text-left"
              >
                <div
                  className="aspect-[4/5] w-full rounded-lg p-2 flex flex-col justify-between"
                  style={{
                    background:
                      idx === 0
                        ? `linear-gradient(155deg, ${safePrimary}, ${safeAccent})`
                        : "#18181B",
                  }}
                >
                  <span className="h-1.5 w-8 rounded-full bg-white/40" />
                  <div className="space-y-1">
                    <span className="block h-2 w-4/5 rounded-full bg-white/80" />
                    <span className="block h-1.5 w-3/5 rounded-full bg-white/40" />
                  </div>
                </div>
                <div className="mt-2 flex items-center justify-between">
                  <span className="text-[10.5px] font-semibold text-[#18181B]">
                    {label}
                  </span>
                  <span className="size-1.5 rounded-full bg-[#15803D]" />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Stage indicator dots */}
      {!ready ? (
        <div className="mt-4 flex items-center justify-center gap-1.5" aria-hidden="true">
          {STAGES.map((s, i) => (
            <span
              key={s.eyebrow}
              className={
                i === stageIndex
                  ? "h-1.5 w-5 rounded-full bg-[#EA5837] transition-all"
                  : "h-1.5 w-1.5 rounded-full bg-[#18181B]/15 transition-all"
              }
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}
