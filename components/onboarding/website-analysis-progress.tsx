"use client";

import { useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import Link from "next/link";
import {
  BrainCircuit,
  BriefcaseBusiness,
  Check,
  Globe2,
  LoaderCircle,
  Palette,
  RotateCcw,
  Search,
  Store,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

const analysisStages = [
  {
    label: "Connecting to your website",
    detail: "Checking that the website is public and safe to read.",
    icon: Globe2,
  },
  {
    label: "Reading your important pages",
    detail: "Studying the homepage, about page and useful business pages.",
    icon: Search,
  },
  {
    label: "Looking through your store",
    detail: "Finding products, collections, descriptions and pricing clues.",
    icon: Store,
  },
  {
    label: "Checking your services",
    detail: "Understanding what you offer and the actions customers can take.",
    icon: BriefcaseBusiness,
  },
  {
    label: "Learning about your customers",
    detail: "Finding audiences, needs, reviews and proof points.",
    icon: Users,
  },
  {
    label: "Capturing your brand style",
    detail:
      "Recognising your voice, colours, fonts, imagery and calls to action.",
    icon: Palette,
  },
  {
    label: "Learning your brand",
    detail: "Turning everything we found into a profile for you to approve.",
    icon: BrainCircuit,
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
    }, 1_650);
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

  return (
    <>
      <div className="flex items-start gap-4">
        <div className="grid size-14 shrink-0 place-items-center rounded-2xl bg-[#fff0eb] text-[#ff5c35]">
          {isWorking ? (
            <LoaderCircle className="animate-spin" aria-hidden="true" />
          ) : (
            <Globe2 aria-hidden="true" />
          )}
        </div>
        <div>
          <p className="eyebrow mb-2">Website analysis</p>
          <h2 className="text-2xl font-semibold tracking-[-.04em] sm:text-3xl">
            {isWorking
              ? "We’re learning your business."
              : showFailure
                ? "We couldn’t finish that scan."
                : "Ready to learn your business."}
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#6c6962]">
            {showFailure
              ? reason ||
                "The website did not respond as expected. Your setup is safe, and you can retry."
              : "Keep this page open while BrandForge works through the checklist. You’ll review everything before we use it."}
          </p>
        </div>
      </div>

      <div
        className="mt-7 h-2 overflow-hidden rounded-full bg-[#e8e5dd]"
        aria-label={`Website analysis ${progress}% complete`}
      >
        <div
          className="h-full rounded-full bg-[#ff5c35] transition-[width] duration-700 ease-out"
          style={{ width: `${progress}%` }}
        />
      </div>
      <div className="mt-2 flex justify-between text-xs font-medium text-[#77736b]">
        <span>
          {isWorking ? "Working in the background" : "Analysis paused"}
        </span>
        <span>{progress}%</span>
      </div>

      <ol className="mt-7 grid gap-2.5" aria-live="polite">
        {analysisStages.map((stage, index) => {
          const complete = isWorking && index < activeIndex;
          const active = isWorking && index === activeIndex;
          const Icon = stage.icon;
          return (
            <li
              key={stage.label}
              className={`flex items-center gap-4 rounded-2xl border px-4 py-3.5 transition-colors ${
                active
                  ? "border-[#ffb39f] bg-[#fff7f4]"
                  : complete
                    ? "border-[#d9eadc] bg-[#f5fbf6]"
                    : "border-[#e4e1d9] bg-white"
              }`}
            >
              <span
                className={`grid size-9 shrink-0 place-items-center rounded-full ${
                  complete
                    ? "bg-[#2e7d32] text-white"
                    : active
                      ? "bg-[#ff5c35] text-white"
                      : "bg-[#f0eee8] text-[#77736b]"
                }`}
              >
                {complete ? (
                  <Check size={17} aria-hidden="true" />
                ) : active ? (
                  <LoaderCircle
                    size={17}
                    className="animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <Icon size={17} aria-hidden="true" />
                )}
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold">
                  {stage.label}
                </span>
                <span className="mt-0.5 block text-xs leading-5 text-[#77736b]">
                  {stage.detail}
                </span>
              </span>
            </li>
          );
        })}
      </ol>

      {showFailure && (
        <div className="mt-7 flex flex-wrap items-center gap-3">
          <Button type="submit" size="lg">
            <RotateCcw size={17} />
            Try website again
          </Button>
          <Link
            href={`/app/onboarding?brandId=${brandId}&step=review${returnTo ? `&returnTo=${encodeURIComponent(returnTo)}` : ""}`}
            className="text-sm font-semibold text-[#6c6962] underline decoration-[#c9c5bb] underline-offset-4"
          >
            Continue with what I enter manually
          </Link>
        </div>
      )}
    </>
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
    <Card className="p-6 sm:p-9">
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
    </Card>
  );
}
