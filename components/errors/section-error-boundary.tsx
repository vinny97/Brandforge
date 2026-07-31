"use client";

import { useEffect } from "react";

import { toastError } from "@/lib/notifications/toast";

export function SectionErrorBoundary({
  error,
  reset,
  title = "We couldn't load this section",
  description = "Your work should still be safe. Please try again.",
}: {
  error: Error & { digest?: string };
  reset: () => void;
  title?: string;
  description?: string;
}) {
  useEffect(() => {
    toastError(error, "section-load");
  }, [error]);

  return (
    <div className="flex min-h-[400px] items-center justify-center p-6">
      <div className="max-w-md rounded-3xl border border-[#e4e1d9] bg-white p-8 text-center shadow-[0_20px_60px_rgba(28,25,20,.08)]">
        <p className="text-xs font-bold uppercase tracking-[.16em] text-[#c24f32]">
          Something needs attention
        </p>
        <h2 className="mt-3 text-2xl font-semibold tracking-[-.04em]">
          {title}
        </h2>
        <p className="mt-3 text-sm leading-6 text-[#6c6962]">{description}</p>
        <button
          type="button"
          onClick={reset}
          className="mt-6 rounded-full bg-[#171716] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#353531] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff5c35] focus-visible:ring-offset-2"
        >
          Try again
        </button>
      </div>
    </div>
  );
}
