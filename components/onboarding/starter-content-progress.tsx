"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  LoaderCircle,
  Sparkles,
  TriangleAlert,
} from "lucide-react";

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

  const cards = Array.from(
    { length: 3 },
    (_, index) => previews[index] ?? null,
  );
  const readyCount = previews.filter(
    (preview) => preview.state === "ready",
  ).length;
  const failedCount = previews.filter(
    (preview) => preview.state === "failed",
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
            : "BrandForge is creating your first three posts."}
        </h2>
        <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-[#6c6962]">
          Each card uses the Brand Brain you just approved. You can continue
          while the final images finish safely in the background.
        </p>
      </div>

      <div className="mx-auto mt-8 grid max-w-3xl grid-cols-3 gap-3 sm:gap-5">
        {cards.map((preview, index) => {
          const state = preview?.state ?? (started ? "waiting" : "creating");
          const content = (
            <div className="relative aspect-[4/5] overflow-hidden rounded-2xl border border-[#e2dee6] bg-[#f3f1f4]">
              {preview?.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={preview.imageUrl}
                  alt={preview.title}
                  className="size-full object-cover"
                />
              ) : (
                <div className="grid size-full place-items-center p-3 text-center">
                  {state === "failed" ? (
                    <TriangleAlert className="text-[#b14a32]" />
                  ) : (
                    <LoaderCircle
                      className={`text-[#8b5daa] ${
                        state === "creating" ? "animate-spin" : "opacity-35"
                      }`}
                    />
                  )}
                </div>
              )}
              <span className="absolute left-2 top-2 rounded-full bg-black/65 px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-white backdrop-blur sm:left-3 sm:top-3 sm:text-[10px]">
                Post {index + 1}
              </span>
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-3 pb-3 pt-10 text-white">
                <p className="line-clamp-2 text-[10px] font-semibold sm:text-xs">
                  {preview?.title ??
                    (state === "waiting" ? "Waiting…" : "Starting…")}
                </p>
              </div>
            </div>
          );
          return preview ? (
            <Link key={preview.id} href={`/app/projects/${preview.projectId}`}>
              {content}
            </Link>
          ) : (
            <div key={`placeholder-${index}`}>{content}</div>
          );
        })}
      </div>

      <div className="mx-auto mt-6 flex max-w-3xl items-center justify-between gap-4 rounded-2xl bg-[#f7f5f9] px-4 py-3 text-sm">
        <span className="flex items-center gap-2 font-semibold">
          {readyCount === 3 ? (
            <Check className="text-[#2f7046]" size={17} />
          ) : (
            <LoaderCircle className="animate-spin text-[#8255a5]" size={17} />
          )}
          {failedCount
            ? `${failedCount} post needs another try`
            : `${readyCount} of 3 previews ready`}
        </span>
        <span className="text-xs text-[#777382]">
          Usually takes 1–2 minutes
        </span>
      </div>

      {started && (
        <div className="mt-7 text-center">
          <Link
            href={`/app/onboarding?brandId=${encodeURIComponent(brandId)}&step=channels`}
            className="inline-flex h-12 items-center gap-2 rounded-full bg-[#201f29] px-6 font-semibold text-white"
          >
            Connect my channels <ArrowRight size={17} />
          </Link>
        </div>
      )}
    </div>
  );
}
