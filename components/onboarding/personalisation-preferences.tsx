"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, Check, LoaderCircle } from "lucide-react";

import { saveOnboardingPreferences } from "@/app/actions/onboarding-preferences";
import {
  AudienceAngleScene,
  BrandStyleScene,
  PaletteExtractionScene,
  type BrandVisualContext,
} from "@/components/onboarding/brand-craft-scenes";
import { Card } from "@/components/ui/card";
import { FREE_PREVIEW_READY_THRESHOLD } from "@/lib/onboarding/conversion/free-preview-policy";
import { OnboardingSubmitButton } from "./onboarding-submit-button";

const mainGoals = [
  {
    value: "GET_CUSTOMERS",
    label: "Bring in more bookings or enquiries",
    recommended: true,
  },
  { value: "PROMOTE_OFFERS", label: "Put a specific offer or service first" },
  { value: "FILL_QUIET_TIMES", label: "Fill quieter times or dates" },
  { value: "LAUNCH_SOMETHING", label: "Launch something new" },
  { value: "BUILD_AWARENESS", label: "Make the brand more recognisable" },
] as const;

const audiences = [
  { value: "NEW_CUSTOMERS", label: "People discovering us for the first time" },
  { value: "REGULARS", label: "Existing customers who should come back" },
  {
    value: "GROUPS_AND_OCCASIONS",
    label: "Groups, celebrations or special occasions",
  },
  {
    value: "DECISION_MAKERS",
    label: "The person choosing or booking for others",
  },
] as const;

const visuals = [
  { value: "REAL_PHOTOS", label: "Use my real photos and products" },
  { value: "WEBSITE_ASSETS", label: "Use my website assets" },
  {
    value: "MIXED_TEMPLATES",
    label: "Mix real assets with designed templates",
    recommended: true,
  },
  {
    value: "AI_WHEN_HELPFUL",
    label: "Use creative AI visuals when helpful",
  },
] as const;

const brandVoices = [
  {
    value: "Warm, approachable, and conversational",
    label: "Warm & conversational",
    hint: "Friendly, human, easy to trust",
    recommended: true,
  },
  {
    value: "Crisp, clear, and authoritative",
    label: "Crisp & authoritative",
    hint: "Confident, direct, expert-led",
  },
  {
    value: "Bold, energetic, and playful",
    label: "Bold & energetic",
    hint: "Punchy hooks with personality",
  },
  {
    value: "Calm, refined, and editorial",
    label: "Calm & editorial",
    hint: "Understated, premium, considered",
  },
] as const;

const steps = [
  "goal",
  "offer",
  "audience",
  "scene-palette",
  "visuals",
  "scene-style",
  "voice",
  "notes",
  "brief",
] as const;

type Step = (typeof steps)[number];
type SceneStep = Extract<Step, `scene-${string}`>;

const sceneSteps = new Set<SceneStep>(["scene-palette", "scene-style"]);

const questionNumber: Partial<Record<Step, number>> = {
  goal: 1,
  offer: 2,
  audience: 3,
  visuals: 4,
  voice: 5,
  notes: 6,
};

const TOTAL_QUESTIONS = 6;
// Crisp, unhurried studio beat — auto-advances cleanly without a manual continue button.
const SCENE_DURATION_MS = 2_400;

function ChoiceButton({
  label,
  hint,
  recommended,
  selected,
  onClick,
}: {
  label: string;
  hint?: string;
  recommended?: boolean;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`group flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition-all duration-150 ${
        selected
          ? "border-[#171716] bg-[#171716] text-white shadow-[0_8px_22px_rgba(23,23,22,0.14)]"
          : "border-[#e7e2da] bg-white text-[#1e1d1b] hover:border-[#cfc7bc] hover:bg-[#fcfaf6]"
      }`}
    >
      <div className="min-w-0">
        <p className="text-sm font-semibold leading-5">{label}</p>
        {hint ? (
          <p
            className={`mt-0.5 text-xs ${
              selected ? "text-white/75" : "text-[#7a746c]"
            }`}
          >
            {hint}
          </p>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {recommended ? (
          <span
            className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] ${
              selected
                ? "bg-white/15 text-white"
                : "bg-[#f5efe8] text-[#7c5838]"
            }`}
          >
            Recommended
          </span>
        ) : null}
        <span
          className={`grid size-5 place-items-center rounded-full border transition ${
            selected
              ? "border-white/30 bg-white text-[#171716]"
              : "border-[#dcd6cc] bg-transparent text-transparent group-hover:border-[#bfb6a8]"
          }`}
        >
          <Check size={12} strokeWidth={3} />
        </span>
      </div>
    </button>
  );
}

type BackgroundBuildState = {
  started: boolean;
  ready: boolean;
  readyCount: number;
  freeCount: number;
};

export function PersonalisationPreferences({
  brandId,
  brand,
  returnTo,
  runId,
  uploadedPhotoCount = 0,
  offerings = [],
  defaults,
  errorMessage,
}: {
  brandId: string;
  brand?: BrandVisualContext;
  returnTo?: string;
  runId?: string;
  /** Real customer uploads already stored for this brand. */
  uploadedPhotoCount?: number;
  /** Confirmed products/services from the business review step. */
  offerings?: string[];
  defaults?: {
    mainGoal?: string | null;
    primaryOffer?: string | null;
    audienceFocus?: string | null;
    visualPreference?: string | null;
    brandVoice?: string | null;
    notes?: string | null;
  };
  errorMessage?: string | null;
}) {
  const [stepIndex, setStepIndex] = useState(0);
  const [mainGoal, setMainGoal] = useState(
    defaults?.mainGoal || "GET_CUSTOMERS",
  );
  const offerChoices = offerings.slice(0, 5);
  const initialCustomOffer =
    defaults?.primaryOffer &&
    defaults.primaryOffer !== "GENERAL_BRAND" &&
    !offerChoices.includes(defaults.primaryOffer)
      ? defaults.primaryOffer
      : "";
  const [primaryOffer, setPrimaryOffer] = useState(
    defaults?.primaryOffer || offerChoices[0] || "GENERAL_BRAND",
  );
  const [customOfferMode, setCustomOfferMode] = useState(
    Boolean(initialCustomOffer),
  );
  const [customOffer, setCustomOffer] = useState(initialCustomOffer);
  const [audienceFocus, setAudienceFocus] = useState(
    defaults?.audienceFocus || "NEW_CUSTOMERS",
  );
  const [visualPreference, setVisualPreference] = useState(
    defaults?.visualPreference || "MIXED_TEMPLATES",
  );
  const [brandVoice, setBrandVoice] = useState(
    defaults?.brandVoice || brandVoices[0].value,
  );
  const [notes, setNotes] = useState(defaults?.notes ?? "");
  const [bgBuild, setBgBuild] = useState<BackgroundBuildState>({
    started: false,
    ready: false,
    readyCount: 0,
    freeCount: FREE_PREVIEW_READY_THRESHOLD,
  });

  const advanceTimerRef = useRef<number | null>(null);
  const kickoffFiredRef = useRef(false);
  const step = steps[stepIndex]!;
  const number = questionNumber[step];

  const clearAdvanceTimer = () => {
    if (advanceTimerRef.current !== null) {
      window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
  };

  const next = () => {
    clearAdvanceTimer();
    setStepIndex((current) => Math.min(current + 1, steps.length - 1));
  };

  const back = () => {
    clearAdvanceTimer();
    setStepIndex((current) => {
      let target = Math.max(0, current - 1);
      while (target > 0 && sceneSteps.has(steps[target] as SceneStep)) {
        target -= 1;
      }
      return target;
    });
  };

  useEffect(() => {
    return () => clearAdvanceTimer();
  }, []);

  // Auto-advance animated brand craft beats without showing any manual continue button.
  useEffect(() => {
    if (!sceneSteps.has(step as SceneStep)) return;
    const timer = window.setTimeout(
      () => setStepIndex((current) => Math.min(current + 1, steps.length - 1)),
      SCENE_DURATION_MS,
    );
    return () => window.clearTimeout(timer);
  }, [step]);

  // As soon as we reach scene-palette (right after goal + offer + audience),
  // kick off the worker in the background so posts are already being created
  // while the user finishes visual direction, brand voice, and notes.
  useEffect(() => {
    if (step !== "scene-palette" || kickoffFiredRef.current) return;
    kickoffFiredRef.current = true;
    setBgBuild((prev) => ({ ...prev, started: true }));

    void (async () => {
      try {
        const res = await fetch("/api/onboarding/kickoff-preview", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            brandId,
            runId: runId ?? null,
            mainGoal,
            primaryOffer,
            audienceFocus,
            visualPreference,
          }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          ready?: boolean;
          readyCount?: number;
          freeCount?: number;
        };
        setBgBuild({
          started: true,
          ready: Boolean(data.ready),
          readyCount: data.readyCount ?? 0,
          freeCount: Math.max(
            FREE_PREVIEW_READY_THRESHOLD,
            data.freeCount ?? FREE_PREVIEW_READY_THRESHOLD,
          ),
        });
      } catch {
        // Best-effort background kickoff; final submit still guarantees queueing.
      }
    })();
  }, [audienceFocus, brandId, mainGoal, primaryOffer, runId, step, visualPreference]);

  // Quietly poll progress once background kickoff has started so the final brief
  // shows live status without ever blocking the user.
  useEffect(() => {
    if (!bgBuild.started || bgBuild.ready) return;
    let active = true;
    const poll = async () => {
      try {
        const res = await fetch(
          `/api/onboarding/preview-status?brandId=${encodeURIComponent(brandId)}`,
          { cache: "no-store" },
        );
        if (!res.ok || !active) return;
        const data = (await res.json()) as {
          ready?: boolean;
          readyCount?: number;
          freeCount?: number;
        };
        if (!active) return;
        setBgBuild({
          started: true,
          ready: Boolean(data.ready),
          readyCount: data.readyCount ?? 0,
          freeCount: Math.max(
            FREE_PREVIEW_READY_THRESHOLD,
            data.freeCount ?? FREE_PREVIEW_READY_THRESHOLD,
          ),
        });
      } catch {
        // ignore
      }
    };
    const timer = window.setInterval(() => {
      void poll();
    }, 4500);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [bgBuild.ready, bgBuild.started, brandId]);

  const selectAndContinue = (update: () => void) => {
    update();
    clearAdvanceTimer();
    advanceTimerRef.current = window.setTimeout(() => {
      advanceTimerRef.current = null;
      setStepIndex((current) => Math.min(current + 1, steps.length - 1));
    }, 170);
  };

  const goalLabel =
    mainGoals.find((goal) => goal.value === mainGoal)?.label ?? mainGoal;
  const offerLabel =
    primaryOffer === "GENERAL_BRAND"
      ? "Your main business experience"
      : primaryOffer;
  const audienceLabel =
    audiences.find((audience) => audience.value === audienceFocus)?.label ??
    audienceFocus;
  const visualLabel =
    visuals.find((visual) => visual.value === visualPreference)?.label ??
    visualPreference;
  const voiceLabel =
    brandVoices.find((v) => v.value === brandVoice)?.label ?? brandVoice;

  return (
    <form
      action={saveOnboardingPreferences}
      className="mx-auto w-full max-w-xl"
    >
      {errorMessage ? (
        <p
          role="alert"
          className="mb-3 rounded-2xl border border-[#f2c4b6] bg-[#fff3ef] px-4 py-3 text-sm font-medium text-[#9f3219]"
        >
          {errorMessage}
        </p>
      ) : null}

      <input type="hidden" name="brandId" value={brandId} />
      {runId ? <input type="hidden" name="runId" value={runId} /> : null}
      {returnTo ? (
        <input type="hidden" name="returnTo" value={returnTo} />
      ) : null}
      <input type="hidden" name="mainGoal" value={mainGoal} />
      <input type="hidden" name="primaryOffer" value={primaryOffer} />
      <input type="hidden" name="audienceFocus" value={audienceFocus} />
      <input type="hidden" name="visualPreference" value={visualPreference} />
      <input type="hidden" name="brandVoice" value={brandVoice} />
      <input type="hidden" name="notes" value={notes} />

      {/* Subtle header bar: question counter + quiet background studio pulse */}
      <div className="mb-3 flex items-center justify-between gap-3 px-1 text-xs text-[#7a746c]">
        <span className="font-medium">
          {number
            ? `Question ${number} of ${TOTAL_QUESTIONS}`
            : step === "brief"
              ? "Your BrandForge brief"
              : "Calibrating your studio"}
        </span>
        {bgBuild.started ? (
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
              bgBuild.ready
                ? "border-[#c7e2d1] bg-[#eef8f1] text-[#246b45]"
                : "border-[#e7e2da] bg-white/90 text-[#5a554e]"
            }`}
          >
            {bgBuild.ready ? (
              <>
                <Check size={11} strokeWidth={3} />
                All {FREE_PREVIEW_READY_THRESHOLD} posts ready
              </>
            ) : (
              <>
                <LoaderCircle size={11} className="animate-spin text-[#e85d35]" />
                Building posts in background ({bgBuild.readyCount}/
                {FREE_PREVIEW_READY_THRESHOLD})
              </>
            )}
          </span>
        ) : null}
      </div>

      <Card className="min-h-[21rem] rounded-3xl border-[#e7e2da] bg-white/95 p-5 shadow-[0_18px_48px_rgba(23,23,22,0.06)] sm:min-h-[24rem] sm:p-7">
        {step === "goal" ? (
          <Question
            title="What would you most like your content to do?"
            detail="This sets the commercial angle for your first posts."
          >
            {mainGoals.map((option) => (
              <ChoiceButton
                key={option.value}
                label={option.label}
                recommended={"recommended" in option && option.recommended}
                selected={mainGoal === option.value}
                onClick={() =>
                  selectAndContinue(() => setMainGoal(option.value))
                }
              />
            ))}
          </Question>
        ) : null}

        {step === "offer" ? (
          <Question
            title="What should we put in front of people first?"
            detail="Choose the offer, product or service that matters most right now."
          >
            {(offerChoices.length
              ? offerChoices.map((offer, index) => ({
                  value: offer,
                  label: offer,
                  recommended: index === 0,
                }))
              : [
                  {
                    value: "GENERAL_BRAND",
                    label: "Our main business or experience",
                    recommended: true,
                  },
                ]
            ).map((option) => (
              <ChoiceButton
                key={option.value}
                label={option.label}
                recommended={option.recommended}
                selected={!customOfferMode && primaryOffer === option.value}
                onClick={() =>
                  selectAndContinue(() => {
                    setCustomOfferMode(false);
                    setPrimaryOffer(option.value);
                  })
                }
              />
            ))}
            <ChoiceButton
              label="Other — type your own"
              selected={customOfferMode}
              onClick={() => {
                clearAdvanceTimer();
                setCustomOfferMode(true);
              }}
            />
            {customOfferMode ? (
              <div className="mt-1 space-y-3 rounded-2xl border border-[#e7e2da] bg-[#faf8f5] p-3.5">
                <input
                  type="text"
                  value={customOffer}
                  maxLength={120}
                  autoFocus
                  onChange={(event) => {
                    const value = event.target.value.slice(0, 120);
                    setCustomOffer(value);
                    if (value.trim()) setPrimaryOffer(value.trim());
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && customOffer.trim()) {
                      event.preventDefault();
                      setPrimaryOffer(customOffer.trim());
                      next();
                    }
                  }}
                  placeholder="e.g. Marketing on autopilot, new launch, consultation…"
                  className="w-full rounded-xl border border-[#dcd6cc] bg-white px-3.5 py-2.5 text-base text-[#171716] outline-none focus:border-[#171716] sm:text-sm"
                />
                <button
                  type="button"
                  disabled={!customOffer.trim()}
                  onClick={() => {
                    const trimmed = customOffer.trim();
                    if (!trimmed) return;
                    setPrimaryOffer(trimmed);
                    next();
                  }}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#171716] px-5 text-sm font-semibold text-white transition hover:bg-black disabled:opacity-40"
                >
                  Continue <ArrowRight size={15} />
                </button>
              </div>
            ) : null}
          </Question>
        ) : null}

        {step === "audience" ? (
          <Question
            title="Who should these first posts speak to?"
            detail="Once you pick this, our studio starts drafting your posts in the background."
          >
            {audiences.map((option) => (
              <ChoiceButton
                key={option.value}
                label={option.label}
                selected={audienceFocus === option.value}
                onClick={() =>
                  selectAndContinue(() => setAudienceFocus(option.value))
                }
              />
            ))}
          </Question>
        ) : null}

        {step === "scene-palette" ? (
          <StudioBeat
            eyebrow="Studio started in background"
            title="Extracting your brand palette"
            detail="Locking in your brand colours and pairing them with your commercial angle while we begin drafting."
          >
            <PaletteExtractionScene brand={brand} />
          </StudioBeat>
        ) : null}

        {step === "visuals" ? (
          <Question
            title="Which visual direction should we prioritise?"
            detail={
              uploadedPhotoCount > 0
                ? `We’ve loaded your ${uploadedPhotoCount} uploaded photo${uploadedPhotoCount === 1 ? "" : "s"} alongside your website imagery.`
                : "Choose how you’d like your posts to balance real imagery and design."
            }
          >
            {visuals.map((option) => (
              <ChoiceButton
                key={option.value}
                label={option.label}
                recommended={"recommended" in option && option.recommended}
                selected={visualPreference === option.value}
                onClick={() =>
                  selectAndContinue(() => setVisualPreference(option.value))
                }
              />
            ))}
          </Question>
        ) : null}

        {step === "scene-style" ? (
          <StudioBeat
            eyebrow="Crafting your identity"
            title="Creating your brand style"
            detail="Setting typography hierarchy, safe margins, and layout rhythm so every post looks unmistakably yours."
          >
            <BrandStyleScene brand={brand} visualDirection={visualLabel} />
          </StudioBeat>
        ) : null}

        {step === "voice" ? (
          <Question
            title="How should your brand sound?"
            detail="We’ll tune headlines and captions to match your natural tone."
          >
            {brandVoices.map((option) => (
              <ChoiceButton
                key={option.value}
                label={option.label}
                hint={option.hint}
                recommended={"recommended" in option && option.recommended}
                selected={brandVoice === option.value}
                onClick={() =>
                  selectAndContinue(() => setBrandVoice(option.value))
                }
              />
            ))}
          </Question>
        ) : null}

        {step === "notes" ? (
          <Question
            title="Anything timely we should know?"
            detail="Optional — add an offer, event, seasonal promo, or leave blank."
          >
            <textarea
              rows={4}
              value={notes}
              onChange={(event) => setNotes(event.target.value.slice(0, 1000))}
              placeholder="e.g. Launch deal £11.99/month, summer menu launching Friday…"
              className="w-full rounded-2xl border border-[#e7e2da] bg-[#fcfaf7] px-4 py-3 text-base leading-6 text-[#171716] outline-none transition focus:border-[#171716] focus:bg-white sm:text-sm"
            />
            <button
              type="button"
              onClick={next}
              className="mt-3 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#171716] px-6 text-sm font-semibold text-white transition hover:bg-black sm:h-11"
            >
              Review my BrandForge brief <ArrowRight size={16} />
            </button>
          </Question>
        ) : null}

        {step === "brief" ? (
          <div className="animate-[onboarding-fade-in_280ms_ease-out] motion-reduce:animate-none">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7a746c]">
              Your BrandForge brief
            </p>
            <h2 className="mt-1.5 text-xl font-semibold tracking-[-0.035em] text-[#171716] sm:text-2xl">
              A deliberate first week, not random posts
            </h2>
            <p className="mt-2 text-sm leading-6 text-[#6c6760]">
              Built from your confirmed website facts, brand palette, and goals.
              Nothing is ever published without your approval.
            </p>

            <div className="mt-4">
              <AudienceAngleScene
                brand={brand}
                goalLabel={goalLabel}
                offerLabel={offerLabel}
                audienceLabel={audienceLabel}
              />
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2.5">
              <BriefTile label="Visual style" value={visualLabel} />
              <BriefTile label="Brand voice" value={voiceLabel} />
            </div>

            <OnboardingSubmitButton
              label={
                bgBuild.ready
                  ? `See my ${FREE_PREVIEW_READY_THRESHOLD} tailored posts`
                  : `Continue to my ${FREE_PREVIEW_READY_THRESHOLD} posts`
              }
              pendingLabel="Opening your studio…"
              className="mt-5 w-full"
            />
          </div>
        ) : null}

        {stepIndex > 0 && !sceneSteps.has(step as SceneStep) ? (
          <button
            type="button"
            onClick={back}
            className="-ml-2 mt-4 inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-[#75706a] transition hover:text-[#171716] sm:ml-0 sm:mt-5 sm:min-h-8 sm:px-0 sm:text-xs"
          >
            <ArrowLeft size={14} /> Back
          </button>
        ) : null}
      </Card>
    </form>
  );
}

function BriefTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-[#ebe6de] bg-[#fbfaf7] px-3.5 py-2.5">
      <p className="text-[10px] font-semibold uppercase tracking-[0.11em] text-[#847e77]">
        {label}
      </p>
      <p className="mt-1 truncate text-xs font-semibold text-[#171716]">
        {value}
      </p>
    </div>
  );
}

function Question({
  title,
  detail,
  children,
}: {
  title: string;
  detail?: string;
  children: ReactNode;
}) {
  return (
    <div className="animate-[onboarding-fade-in_260ms_ease-out] motion-reduce:animate-none">
      <h2 className="text-xl font-semibold tracking-[-0.035em] text-[#171716] sm:text-2xl">
        {title}
      </h2>
      {detail ? (
        <p className="mt-1.5 text-sm leading-6 text-[#6c6760]">{detail}</p>
      ) : null}
      <div className="mt-5 grid gap-2.5">{children}</div>
    </div>
  );
}

/**
 * Auto-advancing brand craft animation beat — intentionally has no manual continue button.
 */
function StudioBeat({
  eyebrow,
  title,
  detail,
  children,
}: {
  eyebrow: string;
  title: string;
  detail: string;
  children: ReactNode;
}) {
  return (
    <div
      aria-live="polite"
      className="flex min-h-[19rem] flex-col items-center justify-center text-center animate-[onboarding-fade-in_280ms_ease-out] motion-reduce:animate-none sm:min-h-[21rem]"
    >
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#e85d35]">
        {eyebrow}
      </p>
      <h2 className="mt-1.5 text-xl font-semibold tracking-[-0.035em] text-[#171716] sm:text-2xl">
        {title}
      </h2>
      <p className="mt-2 max-w-md text-sm leading-6 text-[#6c6760]">{detail}</p>

      <div className="mt-5 w-full">{children}</div>

      <div
        className="mt-5 h-1 w-32 overflow-hidden rounded-full bg-[#ece7df]"
        aria-hidden="true"
      >
        <span className="block h-full w-full origin-left rounded-full bg-[#171716] animate-[onboarding-progress-fill_2.4s_ease-out_forwards] motion-reduce:animate-none" />
      </div>
    </div>
  );
}
