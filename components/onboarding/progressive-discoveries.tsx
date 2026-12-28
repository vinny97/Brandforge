"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { retryOnboardingPreview } from "@/app/actions/onboarding-preview";
import type { BrandVisualContext } from "@/components/onboarding/brand-craft-scenes";
import {
  BrandBrainMicroBeat,
  BrandBrainVisualizer,
} from "@/components/onboarding/brand-brain-visualizer";
import { FREE_PREVIEW_READY_THRESHOLD } from "@/lib/onboarding/conversion/free-preview-policy";
import { cn } from "@/lib/utils";

type PreviewStatus = {
  ready: boolean;
  freeCount: number;
  readyCount: number;
  failedCount: number;
  pendingCount: number;
  status: string | null;
  recoverable?: boolean;
  paymentEligible?: boolean;
  failureReasons?: string[];
  researchStatus?: string | null;
  researchPagesProcessed?: number;
  needsProfileReview?: boolean;
  quickCheckFields?: string[];
};

const SOFT_TIMEOUT_MS = 100_000;

const frequencyOptions = [
  { value: "THREE_PER_WEEK", label: "2–3 times a week" },
  { value: "DAILY", label: "Every day" },
  { value: "WEEKLY", label: "Once a week" },
  { value: "MANUAL_ONLY", label: "Only when I approve" },
] as const;

const priorityOptions = [
  "Product spotlights",
  "Customer proof",
  "Offers & launches",
  "Behind the scenes",
  "Quick tips",
] as const;

const ctaOptions = [
  "Book now",
  "Visit our site",
  "Learn more",
  "Send us a message",
] as const;

const peakTimingOptions = [
  "Weekends",
  "Weekday evenings",
  "Weekday mornings & lunch",
  "Evenly across the week",
] as const;

const strengthOptions = [
  "Quality & craft",
  "Warm atmosphere & service",
  "Great value",
  "Unique local favourite",
  "Fast & convenient",
] as const;

const TOTAL_QUESTIONS = 5;

/**
 * Asks 5 quick optional personalisation questions while the first preview posts
 * build silently in the background. Never tells the user they are waiting on
 * a loading screen unless they finish all questions before generation completes.
 */
export function ProgressiveDiscoveries({
  brandId,
  brand,
  runId,
  continueHref,
  returnTo,
}: {
  brandId: string;
  brand?: BrandVisualContext;
  runId?: string | null;
  continueHref: string;
  returnTo?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [startedAt] = useState(() => Date.now());
  const [elapsedMs, setElapsedMs] = useState(0);
  const [retryCount, setRetryCount] = useState(0);
  const [previewStatus, setPreviewStatus] = useState<PreviewStatus | null>(
    null,
  );

  // Optional personalisation steps (0..4); step 5 means questions done.
  const [bonusStep, setBonusStep] = useState<number>(0);
  const [transitionBeat, setTransitionBeat] = useState<{
    label: string;
    value: string;
    stepNumber: number;
  } | null>(null);
  const [selectedFrequency, setSelectedFrequency] = useState<string | null>(
    null,
  );
  const [selectedPriorities, setSelectedPriorities] = useState<string[]>([]);
  const [selectedTiming, setSelectedTiming] = useState<string | null>(null);
  const [selectedStrengths, setSelectedStrengths] = useState<string[]>([]);
  const [selectedCta, setSelectedCta] = useState<string | null>(null);
  const [savingBonus, setSavingBonus] = useState(false);

  const advanceWithBeat = (
    nextStep: number,
    beat: { label: string; value: string; stepNumber: number },
  ) => {
    setTransitionBeat(beat);
    window.setTimeout(() => {
      setTransitionBeat(null);
      setBonusStep(nextStep);
    }, 1350);
  };

  useEffect(() => {
    const tick = window.setInterval(() => {
      setElapsedMs(Date.now() - startedAt);
    }, 1000);
    return () => window.clearInterval(tick);
  }, [startedAt]);

  useEffect(() => {
    let stopped = false;

    const pollPreview = async () => {
      try {
        const response = await fetch(
          `/api/onboarding/preview-status?brandId=${encodeURIComponent(brandId)}`,
          { cache: "no-store" },
        );
        if (!response.ok || stopped) return;
        const data = (await response.json()) as PreviewStatus;
        if (stopped) return;
        setPreviewStatus(data);

        if (data.needsProfileReview) {
          const reason = data.quickCheckFields?.includes("description")
            ? "Add a short description of what your business does (at least 10 characters) so we can create your first posts."
            : "Please confirm your business details so we can create your first posts.";
          const reviewParams = new URLSearchParams({
            brandId,
            step: "review",
            profile: "invalid",
            reason,
          });
          if (returnTo) reviewParams.set("returnTo", returnTo);
          if (runId) reviewParams.set("runId", runId);
          stopped = true;
          router.replace(`/app/onboarding?${reviewParams.toString()}`);
        }
      } catch {
        // ignore transient poll errors
      }
    };

    void pollPreview();
    const interval = window.setInterval(() => {
      void pollPreview();
    }, 2500);

    return () => {
      stopped = true;
      window.clearInterval(interval);
    };
  }, [brandId, returnTo, router, runId]);

  const targetCount = Math.max(
    FREE_PREVIEW_READY_THRESHOLD,
    previewStatus?.freeCount ?? FREE_PREVIEW_READY_THRESHOLD,
  );
  const readyCount = Math.min(targetCount, previewStatus?.readyCount ?? 0);
  const failedCount = previewStatus?.failedCount ?? 0;
  const ready = Boolean(previewStatus?.ready);

  // Navigate as soon as the user finishes (or skips) the optional questions AND posts are ready.
  useEffect(() => {
    if (bonusStep >= TOTAL_QUESTIONS && ready) {
      router.replace(continueHref);
    }
  }, [bonusStep, continueHref, ready, router]);

  const softTimeout = elapsedMs >= SOFT_TIMEOUT_MS;
  const allFailed = failedCount >= targetCount && readyCount === 0;
  const someFailed = failedCount >= 1 && readyCount < targetCount;
  const hungWithNone = softTimeout && readyCount === 0;
  const showRecovery = !ready && (allFailed || someFailed || hungWithNone);
  const showSupport = showRecovery && retryCount >= 2;

  const saveBonusPayload = async (payload: Record<string, unknown>) => {
    setSavingBonus(true);
    try {
      await fetch("/api/onboarding/bonus-preferences", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brandId, ...payload }),
      });
    } catch {
      // Best-effort; never interrupt onboarding
    } finally {
      setSavingBonus(false);
    }
  };

  const handleSelectFrequency = (value: string) => {
    setSelectedFrequency(value);
    void saveBonusPayload({ postingFrequency: value });
    const label =
      frequencyOptions.find((o) => o.value === value)?.label ?? value;
    advanceWithBeat(1, {
      label: "Calibrating your weekly cadence",
      value: label,
      stepNumber: 1,
    });
  };

  const togglePriority = (label: string) => {
    setSelectedPriorities((prev) =>
      prev.includes(label)
        ? prev.filter((item) => item !== label)
        : prev.length < 3
          ? [...prev, label]
          : prev,
    );
  };

  const handleSavePriorities = () => {
    if (selectedPriorities.length > 0) {
      void saveBonusPayload({ contentPriorities: selectedPriorities });
      advanceWithBeat(2, {
        label: "Syncing your content pillars",
        value: selectedPriorities.join(" · "),
        stepNumber: 2,
      });
    } else {
      setBonusStep(2);
    }
  };

  const handleSelectTiming = (timing: string) => {
    setSelectedTiming(timing);
    void saveBonusPayload({ peakAudienceTiming: timing });
    advanceWithBeat(3, {
      label: "Mapping peak audience windows",
      value: timing,
      stepNumber: 3,
    });
  };

  const toggleStrength = (label: string) => {
    setSelectedStrengths((prev) =>
      prev.includes(label)
        ? prev.filter((item) => item !== label)
        : prev.length < 3
          ? [...prev, label]
          : prev,
    );
  };

  const handleSaveStrengths = () => {
    if (selectedStrengths.length > 0) {
      void saveBonusPayload({ brandStrengths: selectedStrengths });
      advanceWithBeat(4, {
        label: "Weaving strengths into your voice model",
        value: selectedStrengths.join(" · "),
        stepNumber: 4,
      });
    } else {
      setBonusStep(4);
    }
  };

  const handleSelectCta = (cta: string) => {
    setSelectedCta(cta);
    void saveBonusPayload({ defaultCta: cta });
    advanceWithBeat(TOTAL_QUESTIONS, {
      label: "Locking conversion call-to-action",
      value: cta,
      stepNumber: 5,
    });
  };

  const handleSkipStep = () => {
    setBonusStep((prev) => Math.min(TOTAL_QUESTIONS, prev + 1));
  };

  const runRecovery = (mode: "failed_only" | "all") => {
    const formData = new FormData();
    formData.set("brandId", brandId);
    formData.set("mode", mode);
    if (returnTo) formData.set("returnTo", returnTo);
    startTransition(async () => {
      setRetryCount((count) => count + 1);
      await retryOnboardingPreview(formData);
    });
  };

  // Animated 1.35s Brand Brain micro-beat right after each answer
  if (transitionBeat) {
    return (
      <BrandBrainMicroBeat
        label={transitionBeat.label}
        value={transitionBeat.value}
        stepNumber={transitionBeat.stepNumber}
        totalSteps={TOTAL_QUESTIONS}
      />
    );
  }

  // Phase 1: Clean, focused optional personalisation questions (posts build silently in background)
  if (bonusStep < TOTAL_QUESTIONS) {
    return (
      <div className="mx-auto w-full max-w-xl animate-[scan-reveal-in_320ms_ease-out] motion-reduce:animate-none">
        <div className="text-center">
          <p className="text-[12px] font-medium text-[#EA5837]">
            Personalise your plan · {bonusStep + 1} of {TOTAL_QUESTIONS}
          </p>
          <h1 className="mt-1.5 font-serif text-[clamp(1.85rem,3.4vw,2.45rem)] font-normal leading-[1.1] tracking-[-0.02em] text-[#18181B]">
            {bonusStep === 0
              ? "How often would you like to post?"
              : bonusStep === 1
                ? "Which angles do you want more of?"
                : bonusStep === 2
                  ? "When are your customers most active?"
                  : bonusStep === 3
                    ? "What do customers love most about you?"
                    : "What should your default call-to-action be?"}
          </h1>
          <p className="mx-auto mt-1.5 max-w-md text-[14.5px] leading-6 text-[#52525B]">
            {bonusStep === 0
              ? "We’ll use this to pace your weekly content calendar."
              : bonusStep === 1
                ? "Pick up to 3 themes to prioritise in your upcoming weeks."
                : bonusStep === 2
                  ? "We’ll schedule your strongest posts right before peak demand."
                  : bonusStep === 3
                    ? "Pick up to 3 strengths we should weave into your captions."
                    : "You can still customise the call-to-action on any individual post."}
          </p>
        </div>

        <div className="mt-5 rounded-2xl border border-[#18181B]/[0.09] bg-white p-6 text-left shadow-[0_1px_2px_rgba(24,24,27,0.03)]">
          {bonusStep === 0 ? (
            <div className="grid gap-2.5 animate-[onboarding-fade-in_240ms_ease-out] motion-reduce:animate-none">
              {frequencyOptions.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => handleSelectFrequency(option.value)}
                  className={cn(
                    "flex items-center justify-between rounded-xl border px-4 py-3 text-left text-sm font-medium transition",
                    selectedFrequency === option.value
                      ? "border-[#18181B] bg-[#18181B] text-white"
                      : "border-[#18181B]/[0.1] bg-white text-[#18181B] hover:border-[#18181B]/30 hover:bg-[#FAF9F7]",
                  )}
                >
                  <span>{option.label}</span>
                  <Check
                    size={15}
                    className={
                      selectedFrequency === option.value
                        ? "opacity-100"
                        : "opacity-0"
                    }
                  />
                </button>
              ))}
            </div>
          ) : null}

          {bonusStep === 1 ? (
            <div className="animate-[onboarding-fade-in_240ms_ease-out] motion-reduce:animate-none">
              <div className="flex flex-wrap gap-2">
                {priorityOptions.map((option) => {
                  const active = selectedPriorities.includes(option);
                  return (
                    <button
                      key={option}
                      type="button"
                      onClick={() => togglePriority(option)}
                      className={cn(
                        "rounded-full border px-4 py-2 text-sm font-medium transition",
                        active
                          ? "border-[#18181B] bg-[#18181B] text-white"
                          : "border-[#18181B]/[0.12] bg-white text-[#18181B] hover:border-[#18181B]/35 hover:bg-[#FAF9F7]",
                      )}
                    >
                      {option}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={handleSavePriorities}
                className="mt-5 inline-flex h-11 w-full items-center justify-center rounded-xl bg-[#18181B] px-5 text-sm font-semibold text-white transition hover:bg-black"
              >
                {selectedPriorities.length > 0 ? "Continue" : "Skip"}
              </button>
            </div>
          ) : null}

          {bonusStep === 2 ? (
            <div className="grid gap-2.5 animate-[onboarding-fade-in_240ms_ease-out] motion-reduce:animate-none">
              {peakTimingOptions.map((timing) => (
                <button
                  key={timing}
                  type="button"
                  onClick={() => handleSelectTiming(timing)}
                  className={cn(
                    "flex items-center justify-between rounded-xl border px-4 py-3 text-left text-sm font-medium transition",
                    selectedTiming === timing
                      ? "border-[#18181B] bg-[#18181B] text-white"
                      : "border-[#18181B]/[0.1] bg-white text-[#18181B] hover:border-[#18181B]/30 hover:bg-[#FAF9F7]",
                  )}
                >
                  <span>{timing}</span>
                  <Check
                    size={15}
                    className={
                      selectedTiming === timing ? "opacity-100" : "opacity-0"
                    }
                  />
                </button>
              ))}
            </div>
          ) : null}

          {bonusStep === 3 ? (
            <div className="animate-[onboarding-fade-in_240ms_ease-out] motion-reduce:animate-none">
              <div className="flex flex-wrap gap-2">
                {strengthOptions.map((option) => {
                  const active = selectedStrengths.includes(option);
                  return (
                    <button
                      key={option}
                      type="button"
                      onClick={() => toggleStrength(option)}
                      className={cn(
                        "rounded-full border px-4 py-2 text-sm font-medium transition",
                        active
                          ? "border-[#18181B] bg-[#18181B] text-white"
                          : "border-[#18181B]/[0.12] bg-white text-[#18181B] hover:border-[#18181B]/35 hover:bg-[#FAF9F7]",
                      )}
                    >
                      {option}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={handleSaveStrengths}
                className="mt-5 inline-flex h-11 w-full items-center justify-center rounded-xl bg-[#18181B] px-5 text-sm font-semibold text-white transition hover:bg-black"
              >
                {selectedStrengths.length > 0 ? "Continue" : "Skip"}
              </button>
            </div>
          ) : null}

          {bonusStep === 4 ? (
            <div className="grid gap-2.5 animate-[onboarding-fade-in_240ms_ease-out] motion-reduce:animate-none">
              {ctaOptions.map((cta) => (
                <button
                  key={cta}
                  type="button"
                  onClick={() => handleSelectCta(cta)}
                  className={cn(
                    "flex items-center justify-between rounded-xl border px-4 py-3 text-left text-sm font-medium transition",
                    selectedCta === cta
                      ? "border-[#18181B] bg-[#18181B] text-white"
                      : "border-[#18181B]/[0.1] bg-white text-[#18181B] hover:border-[#18181B]/30 hover:bg-[#FAF9F7]",
                  )}
                >
                  <span>{cta}</span>
                  <Check
                    size={15}
                    className={
                      selectedCta === cta ? "opacity-100" : "opacity-0"
                    }
                  />
                </button>
              ))}
            </div>
          ) : null}

          <div className="mt-5 flex items-center justify-between border-t border-[#18181B]/[0.07] pt-4">
            <div className="flex items-center gap-1.5" aria-hidden="true">
              {Array.from({ length: TOTAL_QUESTIONS }).map((_, dot) => (
                <span
                  key={dot}
                  className={cn(
                    "h-1.5 rounded-full transition-all",
                    bonusStep === dot
                      ? "w-5 bg-[#EA5837]"
                      : dot < bonusStep
                        ? "w-1.5 bg-[#18181B]"
                        : "w-1.5 bg-[#18181B]/15",
                  )}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={handleSkipStep}
              disabled={savingBonus}
              className="text-xs font-medium text-[#71717A] transition hover:text-[#18181B]"
            >
              Skip this question
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Phase 2: User finished all questions — animated 3-stage Brand Brain synthesis while final polish completes
  return (
    <div className="mx-auto w-full max-w-xl animate-[scan-reveal-in_320ms_ease-out] text-center motion-reduce:animate-none">
      <div className="rounded-2xl border border-[#18181B]/[0.09] bg-white p-6 shadow-[0_1px_2px_rgba(24,24,27,0.03)] sm:p-7">
        {showRecovery ? (
          <>
            <h1 className="font-serif text-[clamp(1.6rem,3vw,2.1rem)] font-normal leading-[1.12] tracking-[-0.02em] text-[#18181B]">
              We hit a snag preparing your posts
            </h1>
            <p className="mx-auto mt-2 text-sm leading-6 text-[#52525B]">
              Retry below — your preferences and completed posts are saved.
            </p>
            <div className="mt-6 flex flex-col gap-2">
              <button
                type="button"
                disabled={pending}
                aria-busy={pending || undefined}
                onClick={() => runRecovery("failed_only")}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#18181B] px-5 text-sm font-semibold text-white transition hover:bg-black disabled:cursor-wait disabled:opacity-70"
              >
                {pending ? "Retrying…" : "Try again"}
              </button>
              <button
                type="button"
                disabled={pending}
                aria-busy={pending || undefined}
                onClick={() => runRecovery("all")}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-[#18181B]/[0.12] bg-white px-5 text-xs font-semibold text-[#18181B] transition hover:bg-[#F3F1EC] disabled:cursor-wait disabled:opacity-70"
              >
                {pending ? "Regenerating…" : "Regenerate posts"}
              </button>
              {showSupport ? (
                <a
                  href="mailto:hello@brand-forge.co.uk?subject=Onboarding%20preview%20stuck"
                  className="mt-1 text-center text-xs font-medium text-[#71717A] underline underline-offset-2 hover:text-[#18181B]"
                >
                  Contact support
                </a>
              ) : null}
            </div>
          </>
        ) : (
          <>
            <BrandBrainVisualizer
              ready={ready}
              brandName={brand?.name}
              primaryColour={brand?.primaryColour}
              accentColour={brand?.accentColour}
            />
            {ready ? (
              <div className="mt-5">
                <Link
                  href={continueHref}
                  className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-[#18181B] px-5 text-sm font-semibold text-white transition hover:bg-black"
                >
                  See your first posts →
                </Link>
              </div>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
