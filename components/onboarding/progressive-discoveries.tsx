"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, LoaderCircle } from "lucide-react";
import { retryOnboardingPreview } from "@/app/actions/onboarding-preview";
import {
  BrandStyleScene,
  PaletteExtractionScene,
  PostArtboardsScene,
  type BrandVisualContext,
} from "@/components/onboarding/brand-craft-scenes";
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
const HARD_TIMEOUT_MS = 190_000;
const SCENE_ROTATION_MS = 5_200;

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
  "Learn more",
  "Book now",
  "Visit our site",
  "Send us a message",
] as const;

/**
 * Interactive Brand Studio experience while the worker finishes generating
 * the first preview posts. Cycles through bespoke brand-craft animations and
 * gathers helpful extra preferences so the user never sits staring at a spinner.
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
  const [sceneIndex, setSceneIndex] = useState(0);
  const [previewStatus, setPreviewStatus] = useState<PreviewStatus | null>(
    null,
  );

  // Interactive bonus questions while worker finishes in background
  const [bonusStep, setBonusStep] = useState<0 | 1 | 2 | 3>(0);
  const [selectedFrequency, setSelectedFrequency] = useState<string | null>(
    null,
  );
  const [selectedPriorities, setSelectedPriorities] = useState<string[]>([]);
  const [selectedCta, setSelectedCta] = useState<string | null>(null);
  const [savingBonus, setSavingBonus] = useState(false);

  useEffect(() => {
    const tick = window.setInterval(() => {
      setElapsedMs(Date.now() - startedAt);
    }, 1000);
    return () => window.clearInterval(tick);
  }, [startedAt]);

  useEffect(() => {
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (reduced) return;
    const timer = window.setInterval(() => {
      setSceneIndex((current) => (current + 1) % 3);
    }, SCENE_ROTATION_MS);
    return () => window.clearInterval(timer);
  }, []);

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

        if (data.ready) {
          stopped = true;
          router.replace(continueHref);
          return;
        }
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
  }, [brandId, continueHref, returnTo, router, runId]);

  const targetCount = Math.max(
    FREE_PREVIEW_READY_THRESHOLD,
    previewStatus?.freeCount ?? FREE_PREVIEW_READY_THRESHOLD,
  );
  const readyCount = Math.min(targetCount, previewStatus?.readyCount ?? 0);
  const failedCount = previewStatus?.failedCount ?? 0;
  const ready = Boolean(previewStatus?.ready);

  const progress = useMemo(() => {
    if (ready) return 100;
    const postRatio = (readyCount / targetCount) * 74;
    const elapsedEase = Math.min(18, Math.round(elapsedMs / 3500));
    return Math.min(96, Math.max(14, Math.round(14 + postRatio + elapsedEase)));
  }, [elapsedMs, ready, readyCount, targetCount]);

  const hardTimeout = elapsedMs >= HARD_TIMEOUT_MS;
  const softTimeout = elapsedMs >= SOFT_TIMEOUT_MS;
  const allFailed = failedCount >= targetCount && readyCount === 0;
  const someFailed = failedCount >= 1 && readyCount < targetCount;
  const hungWithNone = softTimeout && readyCount === 0;
  const showRecovery = !ready && (allFailed || someFailed || hungWithNone);
  const takingLonger = hardTimeout && !showRecovery && !ready;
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
      // Best-effort; never interrupt studio progress
    } finally {
      setSavingBonus(false);
    }
  };

  const handleSelectFrequency = (value: string) => {
    setSelectedFrequency(value);
    void saveBonusPayload({ postingFrequency: value });
    setBonusStep(1);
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
    }
    setBonusStep(2);
  };

  const handleSelectCta = (cta: string) => {
    setSelectedCta(cta);
    void saveBonusPayload({ defaultCta: cta });
    setBonusStep(3);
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

  const stageLabel = ready
    ? "Your first posts are ready"
    : sceneIndex === 0
      ? "Designing your first posts"
      : sceneIndex === 1
        ? "Applying your brand palette"
        : "Refining your brand style";

  const stageSubline = ready
    ? "Opening your preview…"
    : takingLonger || softTimeout
      ? "Still polishing your visuals — almost there."
      : `Post ${Math.min(readyCount + 1, targetCount)} of ${targetCount} in progress · ${readyCount} of ${targetCount} ready`;

  return (
    <div className="mx-auto w-full max-w-3xl animate-[scan-reveal-in_320ms_ease-out] motion-reduce:animate-none">
      {/* Crisp editorial header — unified with scan, review, and intelligence steps */}
      <div className="text-center">
        <p className="text-[12px] font-medium text-[#EA5837]">
          {ready ? "Studio complete" : "BrandForge Studio"}
        </p>
        <h1 className="mt-2 font-serif text-[clamp(1.85rem,3.6vw,2.65rem)] font-normal leading-[1.08] tracking-[-0.02em] text-[#18181B]">
          {showRecovery
            ? "We hit a snag creating your posts"
            : stageLabel}
        </h1>
        <p className="mx-auto mt-2 max-w-lg text-[14.5px] leading-6 text-[#52525B]">
          {showRecovery
            ? "Retry the failed post below — your completed posts stay saved."
            : stageSubline}
        </p>
      </div>

      {/* Unified subtle status line */}
      <div className="mx-auto mt-5 max-w-xl">
        <div className="h-1 w-full overflow-hidden rounded-full bg-[#18181B]/[0.08]">
          <div
            className={cn(
              "h-full rounded-full transition-[width] duration-700 ease-out",
              showRecovery && allFailed
                ? "bg-[#EA5837]"
                : ready
                  ? "bg-[#15803D]"
                  : "bg-[#18181B]",
            )}
            style={{ width: `${progress}%` }}
          />
        </div>
        <div className="mt-2 flex items-center justify-between text-[12px] font-medium text-[#71717A]">
          <span className="inline-flex items-center gap-1.5">
            {ready ? (
              <Check size={12} className="text-[#15803D]" strokeWidth={3} />
            ) : (
              <LoaderCircle size={12} className="animate-spin text-[#EA5837]" />
            )}
            {ready
              ? `All ${targetCount} posts verified`
              : `${readyCount} of ${targetCount} posts ready`}
          </span>
          <span>Nothing publishes without your approval</span>
        </div>
      </div>

      {/* Main two-column studio layout on desktop, stacked cleanly on mobile */}
      <div className="mt-6 grid gap-4 md:grid-cols-[1.1fr_0.9fr] md:items-start">
        {/* Left: Live animated craft showcase */}
        <div className="rounded-2xl border border-[#18181B]/[0.09] bg-white p-5 shadow-[0_1px_2px_rgba(24,24,27,0.03)]">
          <div className="mb-4 flex items-center justify-between">
            <span className="text-[12px] font-medium text-[#71717A]">
              Live studio preview
            </span>
            <div className="flex items-center gap-1.5" aria-hidden="true">
              {[0, 1, 2].map((dot) => (
                <button
                  key={dot}
                  type="button"
                  onClick={() => setSceneIndex(dot)}
                  className={cn(
                    "h-1.5 rounded-full transition-all",
                    sceneIndex === dot
                      ? "w-5 bg-[#EA5837]"
                      : "w-1.5 bg-[#18181B]/15 hover:bg-[#18181B]/30",
                  )}
                />
              ))}
            </div>
          </div>

          <div
            key={sceneIndex}
            className="animate-[scan-reveal-in_320ms_ease-out] motion-reduce:animate-none"
          >
            {sceneIndex === 0 ? (
              <PostArtboardsScene
                brand={brand}
                readyCount={readyCount}
                totalCount={targetCount}
              />
            ) : sceneIndex === 1 ? (
              <PaletteExtractionScene brand={brand} compact />
            ) : (
              <BrandStyleScene brand={brand} />
            )}
          </div>

          <p className="mt-4 text-center text-xs text-[#71717A]">
            {sceneIndex === 0
              ? "Each post is checked for legibility, brand fit, and clean layout before you see it."
              : sceneIndex === 1
                ? "Using your confirmed brand colours with balanced contrast across every post."
                : "Locking in typography, spacing, and visual hierarchy for your feed."}
          </p>

          {showRecovery ? (
            <div className="mt-4 flex flex-col gap-2 border-t border-[#18181B]/[0.08] pt-4">
              <button
                type="button"
                disabled={pending}
                aria-busy={pending || undefined}
                onClick={() => runRecovery("failed_only")}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#18181B] px-5 text-sm font-semibold text-white transition hover:bg-black disabled:cursor-wait disabled:opacity-70"
              >
                {pending ? "Retrying failed posts…" : "Retry failed posts"}
              </button>
              <button
                type="button"
                disabled={pending}
                aria-busy={pending || undefined}
                onClick={() => runRecovery("all")}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-[#18181B]/[0.12] bg-white px-5 text-xs font-semibold text-[#18181B] transition hover:bg-[#F3F1EC] disabled:cursor-wait disabled:opacity-70"
              >
                {pending ? "Regenerating…" : "Regenerate all posts"}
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
          ) : ready ? (
            <div className="mt-4 border-t border-[#18181B]/[0.08] pt-4">
              <Link
                href={continueHref}
                className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-[#18181B] px-5 text-sm font-semibold text-white transition hover:bg-black"
              >
                See your first posts →
              </Link>
            </div>
          ) : null}
        </div>

        {/* Right: Quick optional questions so the user stays engaged while posts finish */}
        <div className="rounded-2xl border border-[#18181B]/[0.09] bg-white p-5 text-left shadow-[0_1px_2px_rgba(24,24,27,0.03)]">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-medium text-[#71717A]">
              While we finish
            </span>
            {savingBonus ? (
              <span className="text-[11px] text-[#71717A]">Saving…</span>
            ) : bonusStep < 3 ? (
              <span className="text-[11px] text-[#71717A]">
                {bonusStep + 1} of 3 · Optional
              </span>
            ) : null}
          </div>

          {bonusStep === 0 ? (
            <div className="mt-3 animate-[onboarding-fade-in_240ms_ease-out] motion-reduce:animate-none">
              <h2 className="text-base font-semibold tracking-[-0.02em] text-[#171716]">
                How often would you like to post?
              </h2>
              <p className="mt-1 text-xs leading-5 text-[#6c6760]">
                We’ll use this to pace your weekly content calendar.
              </p>
              <div className="mt-3.5 grid gap-2">
                {frequencyOptions.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => handleSelectFrequency(option.value)}
                    className={cn(
                      "flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-xs font-semibold transition",
                      selectedFrequency === option.value
                        ? "border-[#171716] bg-[#171716] text-white"
                        : "border-[#e7e2da] bg-white text-[#1e1d1b] hover:border-[#cfc7bc]",
                    )}
                  >
                    <span>{option.label}</span>
                    <Check
                      size={13}
                      className={
                        selectedFrequency === option.value
                          ? "opacity-100"
                          : "opacity-0"
                      }
                    />
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {bonusStep === 1 ? (
            <div className="mt-3 animate-[onboarding-fade-in_240ms_ease-out] motion-reduce:animate-none">
              <h2 className="text-base font-semibold tracking-[-0.02em] text-[#171716]">
                Which angles do you want more of?
              </h2>
              <p className="mt-1 text-xs leading-5 text-[#6c6760]">
                Pick up to 3 themes for your upcoming weeks.
              </p>
              <div className="mt-3.5 flex flex-wrap gap-2">
                {priorityOptions.map((option) => {
                  const active = selectedPriorities.includes(option);
                  return (
                    <button
                      key={option}
                      type="button"
                      onClick={() => togglePriority(option)}
                      className={cn(
                        "rounded-full border px-3 py-1.5 text-xs font-semibold transition",
                        active
                          ? "border-[#171716] bg-[#171716] text-white"
                          : "border-[#e2dcd3] bg-white text-[#2a2825] hover:border-[#bfb6a8]",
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
                className="mt-4 inline-flex h-9 w-full items-center justify-center rounded-full bg-[#171716] px-4 text-xs font-semibold text-white transition hover:bg-black"
              >
                {selectedPriorities.length > 0 ? "Save & next" : "Skip"}
              </button>
            </div>
          ) : null}

          {bonusStep === 2 ? (
            <div className="mt-3 animate-[onboarding-fade-in_240ms_ease-out] motion-reduce:animate-none">
              <h2 className="text-base font-semibold tracking-[-0.02em] text-[#171716]">
                What should your default call-to-action be?
              </h2>
              <p className="mt-1 text-xs leading-5 text-[#6c6760]">
                You can still customise the CTA on any individual post.
              </p>
              <div className="mt-3.5 grid gap-2">
                {ctaOptions.map((cta) => (
                  <button
                    key={cta}
                    type="button"
                    onClick={() => handleSelectCta(cta)}
                    className={cn(
                      "flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-xs font-semibold transition",
                      selectedCta === cta
                        ? "border-[#171716] bg-[#171716] text-white"
                        : "border-[#e7e2da] bg-white text-[#1e1d1b] hover:border-[#cfc7bc]",
                    )}
                  >
                    <span>{cta}</span>
                    <Check
                      size={13}
                      className={
                        selectedCta === cta ? "opacity-100" : "opacity-0"
                      }
                    />
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {bonusStep === 3 ? (
            <div className="mt-3 animate-[onboarding-fade-in_240ms_ease-out] motion-reduce:animate-none">
              <div className="inline-flex size-9 items-center justify-center rounded-full bg-[#eaf6ee] text-[#246b45]">
                <Check size={17} strokeWidth={2.75} />
              </div>
              <h2 className="mt-3 text-base font-semibold tracking-[-0.02em] text-[#171716]">
                All set — your preferences are saved
              </h2>
              <p className="mt-1 text-xs leading-5 text-[#6c6760]">
                Your weekly plan will follow this cadence and CTA automatically.
                We’ll open your first {targetCount} posts the moment they finish
                quality review.
              </p>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
