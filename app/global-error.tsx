"use client";

import { useEffect } from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("BrandForge critical application error", error);
  }, [error]);

  return (
    <html lang="en">
      <body className="bg-[#f7f5ef] text-[#171716]">
        <main className="mx-auto flex min-h-screen max-w-xl items-center justify-center p-6 text-center">
          <div className="rounded-3xl border border-[#e4e1d9] bg-white p-8 shadow-[0_20px_60px_rgba(28,25,20,.08)] sm:p-10">
            <p className="text-xs font-bold uppercase tracking-[.16em] text-[#c24f32]">
              BrandForge needs a moment
            </p>
            <h1 className="mt-3 text-3xl font-semibold tracking-[-.045em]">
              We hit an unexpected problem.
            </h1>
            <p className="mt-3 text-sm leading-6 text-[#6c6962]">
              Please try again. If this keeps happening, reload BrandForge.
            </p>
            <button
              type="button"
              onClick={reset}
              className="mt-7 rounded-full bg-[#171716] px-5 py-3 text-sm font-semibold text-white"
            >
              Try again
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}
