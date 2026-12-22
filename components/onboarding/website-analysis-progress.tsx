"use client";

import { useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import Link from "next/link";
import { OnboardingSubmitButton } from "@/components/onboarding/onboarding-submit-button";
import { WaitingExperience, type WaitingTip } from "./waiting-experience";

const analysisStages = [
  {
    label: "Connecting to your website",
    detail: "Checking that the website is public and safe to read.",
  },
  {
    label: "Reading your important pages",
    detail: "Studying the homepage, about page and useful business pages.",
  },
  {
    label: "Looking through your store",
    detail: "Finding products, collections, descriptions and pricing clues.",
  },
  {
    label: "Checking your services",
    detail: "Understanding what you offer and the actions customers can take.",
  },
  {
    label: "Learning about your customers",
    detail: "Finding audiences, needs, reviews and proof points.",
  },
  {
    label: "Capturing your brand style",
    detail: "Recognising voice, colours, fonts, imagery and calls to action.",
  },
  {
    label: "Learning your brand",
    detail: "Turning everything we found into a profile for you to approve.",
  },
] as const;

const ANALYSIS_STAGE_DURATION_MS = 3_000;

const tips: WaitingTip[] = [
  {
    title: "Your real photos take centre stage",
    body: "After this step, you can add photos of your products or workspace so every post feels genuinely yours.",
  },
  {
    title: "Only public pages are read",
    body: "We gather your public business details and let you confirm or edit every single line before creating content.",
  },
  {
    title: "Approve everything before it publishes",
    body: "You can review, tweak, or pause any post on your calendar before it ever reaches Instagram or TikTok.",
  },
];

function AnalysisChecklist({
  started,
  failed,
  reason,
  brandId,
  returnTo,
}: {
  started: boolean;
  failed: boolean;
  reason?: string;
  brandId: string;
  returnTo?: string;
}) {
  const { pending } = useFormStatus();
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (!pending) return;
    const interval = window.setInterval(() => {
      setActiveIndex((current) =>
        Math.min(current + 1, analysisStages.length - 1),
      );
    }, ANALYSIS_STAGE_DURATION_MS);
    return () => window.clearInterval(interval);
  }, [pending]);

  const isWorking = pending || (started && !failed);
  const showFailure = failed && !pending;
  const progress = isWorking
    ? Math.min(
        92,
        Math.round(((activeIndex + 1) / analysisStages.length) * 100),
      )
    : failed
      ? 8
      : 4;
  const stage = analysisStages[activeIndex] ?? analysisStages[0];

  return (
    <WaitingExperience
      title={
        showFailure
          ? "We couldn’t finish that scan"
          : isWorking
            ? "Learning your business"
            : "Ready to learn your business"
      }
      subtitle={
        showFailure
          ? reason ||
            "The website did not respond as expected. You can retry safely."
          : "Finding the details needed to create useful content for your brand."
      }
      estimate={!showFailure && isWorking ? "Usually under a minute" : undefined}
      statusTitle={showFailure ? "Analysis paused" : stage.label}
      statusDetail={
        showFailure
          ? reason || "Try again or continue manually."
          : stage.detail
      }
      progress={progress}
      tips={tips}
      failed={showFailure}
      done={false}
      action={
        showFailure ? (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <OnboardingSubmitButton
              label="Try website again"
              pendingLabel="Scanning your website…"
              className="h-11 w-full flex-1 sm:w-full"
            />
            <Link
              href={`/app/onboarding?brandId=${brandId}&step=review${returnTo ? `&returnTo=${encodeURIComponent(returnTo)}` : ""}`}
              className="text-center text-sm font-semibold text-[#6c6962] underline decoration-[#c9c5bb] underline-offset-4"
            >
              Continue manually
            </Link>
          </div>
        ) : null
      }
    />
  );
}

export function WebsiteAnalysisProgress({
  action,
  brandId,
  failed = false,
  reason,
  returnTo,
}: {
  action: (formData: FormData) => void | Promise<void>;
  brandId: string;
  failed?: boolean;
  reason?: string;
  returnTo?: string;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [started, setStarted] = useState(!failed);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (failed) return;
    const timer = window.setTimeout(
      () => formRef.current?.requestSubmit(),
      300,
    );
    return () => window.clearTimeout(timer);
  }, [failed]);

  return (
    <form
      ref={formRef}
      action={action}
      onSubmit={() => {
        setStarted(true);
        setAttempt((current) => current + 1);
      }}
    >
      <input type="hidden" name="brandId" value={brandId} />
      {returnTo && <input type="hidden" name="returnTo" value={returnTo} />}
      <AnalysisChecklist
        key={attempt}
        started={started}
        failed={failed}
        reason={reason}
        brandId={brandId}
        returnTo={returnTo}
      />
    </form>
  );
}
