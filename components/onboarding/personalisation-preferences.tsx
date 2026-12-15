"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Image,
  type LucideIcon,
  Search,
  Sparkles,
  WandSparkles,
} from "lucide-react";

import { saveOnboardingPreferences } from "@/app/actions/onboarding-preferences";
import { Card } from "@/components/ui/card";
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

const steps = [
  "intro",
  "goal",
  "processing-goal",
  "offer",
  "processing-offer",
  "audience",
  "processing-audience",
  "visuals",
  "processing-visuals",
  "notes",
  "brief",
] as const;

type Step = (typeof steps)[number];

const questionNumber: Partial<Record<Step, number>> = {
  goal: 1,
  offer: 2,
  audience: 3,
  visuals: 4,
  notes: 5,
};

type ProcessingStep = Extract<Step, `processing-${string}`>;

const processingSteps = new Set<ProcessingStep>([
  "processing-goal",
  "processing-offer",
  "processing-audience",
  "processing-visuals",
]);

// These are intentional reassurance moments, not artificial loading screens.
// Keep them long enough to be read, but always offer “Continue now”.
const PROCESSING_MOMENT_DURATION_MS = 3_200;

function ChoiceButton({
  label,
  recommended,
  selected,
  onClick,
}: {
  label: string;
  recommended?: boolean;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left text-sm font-semibold transition ${
        selected
          ? "border-[#b987d3] bg-[#faf6ff] text-[#30243a] shadow-[0_6px_18px_rgba(92,59,112,.08)]"
          : "border-[#ebe6ea] bg-white text-[#302b34] hover:border-[#d9c7e4] hover:bg-[#fdfaff]"
      }`}
    >
      <span>{label}</span>
      {recommended ? (
        <span className="shrink-0 rounded-full bg-[#f1e7f8] px-2 py-1 text-[10px] font-bold uppercase tracking-[.08em] text-[#794d98]">
          Recommended
        </span>
      ) : null}
    </button>
  );
}

export function PersonalisationPreferences({
  brandId,
  returnTo,
  runId,
  uploadedPhotoCount = 0,
  offerings = [],
  defaults,
  errorMessage,
}: {
  brandId: string;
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
  const [notes, setNotes] = useState(defaults?.notes ?? "");
  const advanceTimerRef = useRef<number | null>(null);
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
      while (
        target > 0 &&
        processingSteps.has(steps[target] as ProcessingStep)
      ) {
        target -= 1;
      }
      return target;
    });
  };

  useEffect(() => {
    return () => clearAdvanceTimer();
  }, []);

  useEffect(() => {
    if (!processingSteps.has(step as ProcessingStep)) return;
    const timer = window.setTimeout(
      () => setStepIndex((current) => Math.min(current + 1, steps.length - 1)),
      PROCESSING_MOMENT_DURATION_MS,
    );
    return () => window.clearTimeout(timer);
  }, [step]);

  const selectAndContinue = (update: () => void) => {
    update();
    clearAdvanceTimer();
    advanceTimerRef.current = window.setTimeout(() => {
      advanceTimerRef.current = null;
      setStepIndex((current) => Math.min(current + 1, steps.length - 1));
    }, 180);
  };
  return (
    <form
      action={saveOnboardingPreferences}
      className="mx-auto w-full max-w-xl"
    >
      {errorMessage ? (
        <p
          role="alert"
          className="mb-3 rounded-2xl border border-[#f4c5b8] bg-[#fff1ed] px-4 py-3 text-sm font-medium text-[#9f3219]"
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
      <input type="hidden" name="notes" value={notes} />

      <div className="mb-3 px-1 text-xs text-[#8a8391]">
        {number ? `Question ${number} of 5` : "Personalising your plan"}
      </div>

      <Card className="min-h-[20rem] p-4 shadow-[0_16px_46px_rgba(35,31,49,.07)] sm:min-h-[25rem] sm:p-7">
        {step === "intro" ? (
          <div className="flex min-h-[18rem] flex-col items-center justify-center text-center sm:min-h-[21rem]">
            <span className="grid size-14 place-items-center rounded-2xl bg-[#f4eafa] text-[#8255a5]">
              <Sparkles size={25} />
            </span>
            <h2 className="mt-5 text-2xl font-semibold tracking-[-.045em]">
              Let&apos;s shape your first week
            </h2>
            <p className="mt-3 max-w-md text-sm leading-6 text-[#6c6962]">
              Answer five quick questions so your first two posts are built
              around what you actually need right now.
            </p>
            <button
              type="button"
              onClick={next}
              className="mt-6 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#171716] px-6 text-sm font-semibold text-white sm:mt-7 sm:h-11 sm:w-auto"
            >
              Start <ArrowRight size={16} />
            </button>
          </div>
        ) : null}

        {step === "goal" ? (
          <Question title="What would you most like your content to do?">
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

        {step === "processing-goal" ? (
          <ProcessingMoment
            Icon={Search}
            eyebrow="Building around your goal"
            title="Matching the right content opportunities"
            detail="We’re combining your goal with the verified details we found about your business."
            checks={[
              "Gathering your business details",
              "Finding useful content angles",
            ]}
            onSkip={next}
          />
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
              <div className="mt-1 space-y-3 rounded-2xl border border-[#e3d7ec] bg-[#fbf8fd] p-3.5">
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
                  className="w-full rounded-xl border border-[#dcd2e4] bg-white px-3.5 py-2.5 text-base text-[#302b34] outline-none focus:border-[#9b6ec2] sm:text-sm"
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
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#171716] px-5 text-sm font-semibold text-white disabled:opacity-40"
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
            detail="This helps us choose the right reason to care, not just a pretty image."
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

        {step === "processing-offer" ? (
          <ProcessingMoment
            Icon={uploadedPhotoCount > 0 ? Image : Search}
            eyebrow={
              uploadedPhotoCount > 0
                ? `Reviewing ${uploadedPhotoCount} uploaded photo${uploadedPhotoCount === 1 ? "" : "s"}`
                : "Reviewing your available visuals"
            }
            title={
              uploadedPhotoCount > 0
                ? "Finding the strongest images for your posts"
                : "Looking for visuals that feel like your business"
            }
            detail={
              uploadedPhotoCount > 0
                ? "We’ll prioritise your real photos, then use suitable website imagery where it helps."
                : "We’ll favour suitable approved website imagery, and only use AI when a real visual is not available."
            }
            checks={
              uploadedPhotoCount > 0
                ? [
                    "Reviewing image quality and crop",
                    "Keeping your real business recognisable",
                  ]
                : [
                    "Checking approved website imagery",
                    "Keeping the visual direction evidence-led",
                  ]
            }
            onSkip={next}
          />
        ) : null}

        {step === "processing-audience" ? (
          <ProcessingMoment
            Icon={WandSparkles}
            eyebrow="Focusing on the right people"
            title="Shaping the reason they should care"
            detail="We’ll use this to turn your offer into a post with a clear customer reason, not generic brand copy."
            checks={[
              "Matching the offer to the audience",
              "Choosing a useful content angle",
            ]}
            onSkip={next}
          />
        ) : null}

        {step === "visuals" ? (
          <Question title="Which visual direction should we prioritise?">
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

        {step === "processing-visuals" ? (
          <ProcessingMoment
            Icon={Sparkles}
            eyebrow="Preparing your creative direction"
            title="Bringing your choices together"
            detail="Your posts stay editable and nothing is published without your approval."
            checks={[
              "Applying your visual direction",
              "Keeping copy clear and editable",
            ]}
            onSkip={next}
          />
        ) : null}

        {step === "notes" ? (
          <Question
            title="Anything timely we should know?"
            detail="Optional—add an offer, event or launch, or leave this blank."
          >
            <textarea
              rows={5}
              value={notes}
              onChange={(event) => setNotes(event.target.value.slice(0, 1000))}
              placeholder="e.g. We’re launching a summer menu next week…"
              className="w-full rounded-2xl border border-[#ebe6ea] bg-white px-4 py-3 text-base leading-6 text-[#302b34] outline-none focus:border-[#c9a4df] sm:text-sm"
            />
            <button
              type="button"
              onClick={next}
              className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#171716] px-6 text-sm font-semibold text-white sm:h-11"
            >
              Review my BrandForge brief <ArrowRight size={16} />
            </button>
          </Question>
        ) : null}

        {step === "brief" ? (
          <div className="animate-[onboarding-fade-in_280ms_ease-out] motion-reduce:animate-none">
            <p className="text-[11px] font-bold uppercase tracking-[.14em] text-[#8255a5]">
              Your BrandForge brief
            </p>
            <h2 className="mt-2 text-xl font-semibold tracking-[-.04em] sm:text-2xl">
              A deliberate first week, not random posts
            </h2>
            <p className="mt-2.5 text-sm leading-6 text-[#6c6962] sm:mt-3">
              This is the strategy we will use for your two ready-to-edit
              previews and the wider first-week plan.
            </p>
            <div className="mt-4 grid gap-2.5 sm:mt-5 sm:gap-3">
              <BriefLine
                label="Commercial focus"
                value={
                  mainGoals.find((goal) => goal.value === mainGoal)?.label ??
                  mainGoal
                }
              />
              <BriefLine
                label="Priority offer"
                value={
                  primaryOffer === "GENERAL_BRAND"
                    ? "Your main business experience"
                    : primaryOffer
                }
              />
              <BriefLine
                label="Audience"
                value={
                  audiences.find((audience) => audience.value === audienceFocus)
                    ?.label ?? audienceFocus
                }
              />
              <BriefLine
                label="Visual direction"
                value={
                  visuals.find((visual) => visual.value === visualPreference)
                    ?.label ?? visualPreference
                }
              />
              <BriefLine
                label="First-week mix"
                value="One booking-driving post, one authority-building post, then three locked ideas ready to unlock."
              />
            </div>
            <p className="mt-4 text-xs leading-5 text-[#777382] sm:mt-5">
              Every preview uses a real business fact and a distinct commercial
              reason to exist. Nothing is published without your approval.
            </p>
            <OnboardingSubmitButton
              label="Create my two tailored posts"
              pendingLabel="Building your strategy and creatives…"
              className="mt-5 w-full"
            />
          </div>
        ) : null}

        {stepIndex > 0 && !processingSteps.has(step as ProcessingStep) ? (
          <button
            type="button"
            onClick={back}
            className="-ml-2 mt-4 inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-[#776f7d] hover:text-[#30243a] sm:ml-0 sm:mt-5 sm:min-h-8 sm:px-0 sm:text-xs"
          >
            <ArrowLeft size={14} /> Back
          </button>
        ) : null}
      </Card>
    </form>
  );
}

function BriefLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-[#e9e3ea] bg-[#fdfcff] px-3.5 py-3">
      <p className="text-[10px] font-bold uppercase tracking-[.12em] text-[#8255a5]">
        {label}
      </p>
      <p className="mt-1 text-sm font-semibold leading-5 text-[#332d38]">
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
    <div className="animate-[onboarding-fade-in_280ms_ease-out] motion-reduce:animate-none">
      <h2 className="text-xl font-semibold tracking-[-.035em] sm:text-2xl">
        {title}
      </h2>
      {detail ? (
        <p className="mt-2 text-sm leading-6 text-[#6c6962]">{detail}</p>
      ) : null}
      <div className="mt-5 grid gap-2">{children}</div>
    </div>
  );
}

function ProcessingMoment({
  Icon,
  eyebrow,
  title,
  detail,
  checks,
  onSkip,
}: {
  Icon: LucideIcon;
  eyebrow: string;
  title: string;
  detail: string;
  checks: string[];
  onSkip: () => void;
}) {
  return (
    <div
      aria-live="polite"
      className="flex min-h-[18rem] flex-col items-center justify-center text-center animate-[onboarding-fade-in_280ms_ease-out] motion-reduce:animate-none sm:min-h-[20rem]"
    >
      <span className="grid size-14 place-items-center rounded-2xl bg-[#fff2e8] text-[#c26b2b] shadow-[0_10px_24px_rgba(194,107,43,.12)]">
        <Icon
          size={24}
          className="animate-[pulse_1.8s_ease-in-out_infinite] motion-reduce:animate-none"
        />
      </span>
      <p className="mt-5 text-[11px] font-bold uppercase tracking-[.14em] text-[#a4602b]">
        {eyebrow}
      </p>
      <h2 className="mt-2 text-xl font-semibold tracking-[-.04em] sm:text-2xl">
        {title}
      </h2>
      <p className="mt-3 max-w-md text-sm leading-6 text-[#6c6962]">{detail}</p>
      <div className="mt-5 grid w-full max-w-sm gap-2 text-left">
        {checks.map((check, index) => (
          <div
            key={check}
            className="flex items-center gap-2 rounded-xl border border-[#eee8e3] bg-[#fbfaf8] px-3 py-2.5 text-xs font-medium text-[#5f5962] animate-[onboarding-fade-in_280ms_ease-out_both] motion-reduce:animate-none"
            style={{ animationDelay: `${180 + index * 180}ms` }}
          >
            <span className="grid size-5 shrink-0 place-items-center rounded-full bg-[#e8f5ec] text-[#2f7046]">
              <Check size={12} strokeWidth={3} />
            </span>
            {check}
          </div>
        ))}
      </div>
      <div
        className="mt-5 h-1 w-40 overflow-hidden rounded-full bg-[#f0e9e5]"
        aria-hidden="true"
      >
        <span className="block h-full w-2/3 origin-left rounded-full bg-gradient-to-r from-[#ff7656] via-[#d86ed5] to-[#b869f3] animate-[pulse_1.1s_ease-in-out_infinite] motion-reduce:animate-none" />
      </div>
      <button
        type="button"
        onClick={onSkip}
        className="mt-4 inline-flex min-h-11 items-center rounded-full px-4 text-xs font-semibold text-[#776f7d] underline decoration-[#cfc4d1] underline-offset-4"
      >
        Continue now
      </button>
    </div>
  );
}
