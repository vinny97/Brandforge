"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { ArrowRight, Check, LoaderCircle, Sparkles } from "lucide-react";

export type StarterPreview = {
  id: string;
  projectId: string;
  title: string;
  imageUrl: string | null;
  state: "waiting" | "creating" | "ready" | "failed";
};

export function StarterContentProgress({
  action,
  brandId,
  previews,
  started,
}: {
  action: (formData: FormData) => void | Promise<void>;
  brandId: string;
  previews: StarterPreview[];
  started: boolean;
}) {
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (started) return;
    const timer = window.setTimeout(
      () => formRef.current?.requestSubmit(),
      350,
    );
    return () => window.clearTimeout(timer);
  }, [started]);

  const readyCount = previews.filter(
    (preview) => preview.state === "ready",
  ).length;

  return (
    <div className="rounded-[28px] border border-[#e7e3ea] bg-white p-6 shadow-[0_18px_50px_rgba(35,31,49,.07)] sm:p-9">
      <form ref={formRef} action={action}>
        <input type="hidden" name="onboarding" value="true" />
      </form>

      <div className="text-center">
        <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-[#f1e7f8] text-[#794d98]">
          {readyCount === 3 ? <Check size={25} /> : <Sparkles size={25} />}
        </span>
        <p className="mt-5 text-xs font-bold uppercase tracking-[.16em] text-[#9161b0]">
          Your first content
        </p>
        <h2 className="mt-2 text-3xl font-semibold tracking-[-.045em] sm:text-4xl">
          {readyCount === 3
            ? "Your first three posts are ready."
            : started
              ? "Your first three posts are now generating."
              : "Getting your first three posts ready."}
        </h2>
        <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-[#6c6962]">
          You can continue setting up BrandForge and connect your channels. Your
          posts will appear in Posts as soon as they&apos;re ready.
        </p>
        {started && (
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link
              href={`/app/onboarding?brandId=${encodeURIComponent(brandId)}&step=channels`}
              className="inline-flex h-12 items-center gap-2 rounded-full bg-[#201f29] px-6 font-semibold text-white"
            >
              Continue to connect channels <ArrowRight size={17} />
            </Link>
            <Link
              href="/app/library"
              className="inline-flex h-12 items-center gap-2 rounded-full border border-[#dcd7e1] bg-white px-6 font-semibold text-[#4f4955]"
            >
              View posts
            </Link>
          </div>
        )}
      </div>

      {started && readyCount < 3 && (
        <div className="mx-auto mt-7 flex max-w-xl items-center justify-center gap-2 rounded-2xl bg-[#f7f5f9] px-4 py-3 text-sm font-semibold text-[#625b69]">
          <LoaderCircle className="animate-spin text-[#8255a5]" size={17} />
          Generating safely in the background
        </div>
      )}
    </div>
  );
}
