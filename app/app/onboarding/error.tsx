"use client";

import { useEffect } from "react";

import { toastError } from "@/lib/notifications/toast";

export default function OnboardingError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    toastError(error, "onboarding-load");
  }, [error]);

  return (
    <div className="mx-auto max-w-xl py-16 text-center">
      <div className="rounded-3xl border border-[#e4e1d9] bg-white p-8 shadow-[0_20px_60px_rgba(28,25,20,.08)] sm:p-10">
        <p className="text-xs font-bold uppercase tracking-[.16em] text-[#c24f32]">
          Setup interrupted
        </p>
        <h1 className="mt-3 text-3xl font-semibold tracking-[-.045em]">
          We couldn’t load this step.
        </h1>
        <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-[#6c6962]">
          Your progress is safe. Try loading the step again, or return to the
          start of setup if the problem continues.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={reset}
            className="rounded-full bg-[#171716] px-5 py-3 text-sm font-semibold text-white"
          >
            Try again
          </button>
          <a
            href="/app/onboarding"
            className="rounded-full border border-[#d9d4cc] bg-white px-5 py-3 text-sm font-semibold text-[#302e2a]"
          >
            Return to setup
          </a>
        </div>
      </div>
    </div>
  );
}
