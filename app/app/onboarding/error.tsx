"use client";

import { useEffect, useMemo } from "react";
import { useSearchParams } from "next/navigation";

import { toastError } from "@/lib/notifications/toast";

export default function OnboardingError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const searchParams = useSearchParams();
  const manualSetupHref = useMemo(() => {
    const brandId = searchParams.get("brandId");
    if (!brandId) return "/app";
    return `/app/onboarding?brandId=${encodeURIComponent(brandId)}&step=review&profile=invalid&reason=${encodeURIComponent("We could not load the previous setup step. Please enter or review your business details manually.")}`;
  }, [searchParams]);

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
          Your saved details are safe. Try again, continue with manual setup, or
          return to your dashboard.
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
            href={manualSetupHref}
            className="rounded-full border border-[#d9d4cc] bg-white px-5 py-3 text-sm font-semibold text-[#302e2a]"
          >
            Continue manually
          </a>
          <a
            href="/app"
            className="rounded-full border border-[#d9d4cc] bg-white px-5 py-3 text-sm font-semibold text-[#302e2a]"
          >
            Go to dashboard
          </a>
        </div>
      </div>
    </div>
  );
}
