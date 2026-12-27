"use client";

import { useEffect, useState } from "react";
import { Check } from "@phosphor-icons/react";

export type DiscoveryItem = {
  id: string;
  label: string;
  detail?: string;
  status: "pending" | "active" | "done";
};

export type EditorialScanData = {
  businessName?: string | null;
  shortDescription?: string | null;
  colours?: string[];
  fonts?: string[];
  logoUrl?: string | null;
  offerings?: string[];
  imageCount?: number;
};

const CHAPTER_META: Record<
  string,
  {
    eyebrow: string;
    findingTitle: string;
    foundTitle: string;
    findingActivities: string[];
    nextCue: string;
    whisper: string;
  }
> = {
  style: {
    eyebrow: "Brand style",
    findingTitle: "Finding your brand style…",
    foundTitle: "Your brand style",
    findingActivities: [
      "Sampling your website’s colours…",
      "Detecting your visual tone & fonts…",
      "Looking for your logo…",
    ],
    nextCue: "Next: getting to know your business…",
    whisper:
      "We lock in your colours and look once so every post feels unmistakably yours.",
  },
  business: {
    eyebrow: "Your business",
    findingTitle: "Getting to know your business…",
    foundTitle: "Business profile ready",
    findingActivities: [
      "Reading your homepage & about page…",
      "Understanding who you serve…",
      "Summarising what makes you stand out…",
    ],
    nextCue: "Next: learning what you offer…",
    whisper:
      "Built directly from your public website — you review and edit everything next.",
  },
  offerings: {
    eyebrow: "What you offer",
    findingTitle: "Learning what you offer…",
    foundTitle: "Your core offerings",
    findingActivities: [
      "Scanning your menus, products & services…",
      "Picking out your signature offers…",
      "Filtering out navigation & page noise…",
    ],
    nextCue: "Next: selecting your best photos…",
    whisper:
      "Every caption and idea is anchored in the real products and services you sell.",
  },
  images: {
    eyebrow: "Your photography",
    findingTitle: "Selecting your best photos…",
    foundTitle: "Real photos ready",
    findingActivities: [
      "Gathering high-resolution photos from your site…",
      "Checking framing for Instagram & TikTok…",
      "Preparing your visual library…",
    ],
    nextCue: "Opening your business review…",
    whisper:
      "Authentic photos of your business consistently outperform generic stock.",
  },
};

function selectStageItem(items: DiscoveryItem[]) {
  const active = items.find((item) => item.status === "active");
  if (active) return active;
  for (let i = items.length - 1; i >= 0; i -= 1) {
    if (items[i]?.status === "done") return items[i];
  }
  return items[0];
}

function LivePulseDot({ tone = "accent" }: { tone?: "accent" | "muted" }) {
  const colour = tone === "accent" ? "bg-[#EA5837]" : "bg-[#71717A]";
  return (
    <span className="relative inline-flex size-2.5 items-center justify-center">
      <span
        aria-hidden="true"
        className={`absolute inline-flex size-full rounded-full ${colour} animate-[scan-ring_1.8s_cubic-bezier(0,0,0.2,1)_infinite] motion-reduce:hidden`}
      />
      <span className={`relative inline-flex size-2 rounded-full ${colour}`} />
    </span>
  );
}

function ShimmerSheen({ delayMs = 0 }: { delayMs?: number }) {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-y-0 left-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/75 to-transparent animate-[scan-sheen_2.1s_ease-in-out_infinite] motion-reduce:hidden"
      style={{ animationDelay: `${delayMs}ms` }}
    />
  );
}

function BrandStyleMoment({
  isFound,
  colours,
  fonts,
  logoUrl,
  detail,
}: {
  isFound: boolean;
  colours: string[];
  fonts: string[];
  logoUrl?: string | null;
  detail?: string;
}) {
  if (!isFound) {
    return (
      <div
        className="mt-10 flex items-center justify-center gap-3.5 sm:gap-5"
        aria-hidden="true"
      >
        {["#EDE9E1", "#F5EFE6", "#E8E3D9", "#F2EDE5"].map((tint, i) => (
          <div
            key={i}
            className="relative size-14 overflow-hidden rounded-2xl border border-[#18181B]/[0.09] shadow-[0_6px_18px_rgba(24,24,27,0.04)] sm:size-18"
            style={{ backgroundColor: tint }}
          >
            <ShimmerSheen delayMs={i * 220} />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="mt-9 flex flex-col items-center gap-6">
      {logoUrl ? (
        <div className="flex h-16 max-w-[200px] items-center justify-center rounded-2xl border border-[#18181B]/[0.08] bg-white px-5 py-3 shadow-[0_6px_20px_rgba(24,24,27,0.04)] animate-[scan-spring-in_460ms_ease-out_both]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={logoUrl}
            alt="Detected brand logo"
            className="max-h-10 max-w-full object-contain"
          />
        </div>
      ) : null}

      {colours.length > 0 ? (
        <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-5">
          {colours.slice(0, 4).map((hex, index) => (
            <div
              key={hex}
              className="flex flex-col items-center gap-2 animate-[scan-spring-in_460ms_ease-out_both]"
              style={{ animationDelay: `${index * 85}ms` }}
            >
              <span
                className="size-16 rounded-2xl border border-[#18181B]/[0.12] shadow-[0_8px_24px_rgba(24,24,27,0.07)] sm:size-20"
                style={{ backgroundColor: hex }}
              />
              <span className="font-mono text-[11px] uppercase tracking-wider text-[#71717A] tabular-nums">
                {hex}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <p className="max-w-md text-[15px] leading-relaxed text-[#52525B]">
          {detail || "Visual tone and brand aesthetic captured from your site."}
        </p>
      )}

      {fonts.length > 0 ? (
        <div className="flex flex-wrap items-center justify-center gap-2">
          {fonts.map((font) => (
            <span
              key={font}
              className="rounded-lg border border-[#18181B]/[0.09] bg-white px-3 py-1 text-xs font-medium text-[#52525B]"
            >
              {font}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function BusinessMoment({
  isFound,
  websiteHost,
  shortDescription,
}: {
  isFound: boolean;
  websiteHost?: string | null;
  shortDescription?: string | null;
}) {
  if (!isFound) {
    return (
      <div className="mt-9 w-full max-w-sm">
        <div className="relative overflow-hidden rounded-2xl border border-[#18181B]/[0.09] bg-white p-4 text-left shadow-[0_8px_24px_rgba(24,24,27,0.04)]">
          {/* Minimal browser chrome */}
          <div className="flex items-center gap-2 border-b border-[#18181B]/[0.07] pb-2.5">
            <span className="size-2 rounded-full bg-[#18181B]/15" />
            <span className="size-2 rounded-full bg-[#18181B]/15" />
            <span className="size-2 rounded-full bg-[#18181B]/15" />
            {websiteHost ? (
              <span className="ml-1.5 truncate font-mono text-[11px] text-[#71717A]">
                {websiteHost}
              </span>
            ) : null}
          </div>
          {/* Wireframe copy lines with live scanning beam */}
          <div className="relative mt-3.5 space-y-2.5 py-1">
            <div className="h-2.5 w-2/3 rounded-full bg-[#18181B]/[0.08]" />
            <div className="h-2 w-full rounded-full bg-[#18181B]/[0.05]" />
            <div className="h-2 w-5/6 rounded-full bg-[#18181B]/[0.05]" />
            <div className="h-2 w-3/5 rounded-full bg-[#18181B]/[0.05]" />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-5 bg-gradient-to-b from-transparent via-[#EA5837]/15 to-transparent animate-[scan-beam_2.4s_ease-in-out_infinite] motion-reduce:hidden"
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-5 flex flex-col items-center gap-4 animate-[scan-reveal-in_420ms_ease-out_both]">
      {shortDescription ? (
        <p className="max-w-xl text-[15px] leading-[1.65] text-[#52525B] sm:text-[17px]">
          {shortDescription}
        </p>
      ) : null}
      {websiteHost ? (
        <span className="text-xs font-medium text-[#71717A]">
          {websiteHost}
        </span>
      ) : null}
    </div>
  );
}

function OfferingsMoment({
  isFound,
  offerings,
  detail,
}: {
  isFound: boolean;
  offerings: string[];
  detail?: string;
}) {
  if (!isFound) {
    return (
      <div
        className="mt-10 flex max-w-md flex-wrap items-center justify-center gap-2.5"
        aria-hidden="true"
      >
        {[96, 124, 108, 118, 92].map((width, i) => (
          <span
            key={i}
            className="relative h-10 overflow-hidden rounded-xl border border-[#18181B]/[0.09] bg-[#F3F1EC]"
            style={{ width: `${width}px` }}
          >
            <ShimmerSheen delayMs={i * 190} />
          </span>
        ))}
      </div>
    );
  }

  const pills =
    offerings.length > 0
      ? offerings
      : detail
        ? detail
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
        : [];

  if (!pills.length) {
    return (
      <p className="mt-5 max-w-md text-[15px] leading-relaxed text-[#52525B]">
        You can confirm or add your top products and services on the next
        screen.
      </p>
    );
  }

  return (
    <div className="mt-8 flex max-w-2xl flex-wrap items-center justify-center gap-2.5 sm:gap-3">
      {pills.slice(0, 6).map((item, index) => (
        <span
          key={item}
          className="rounded-xl border border-[#18181B]/[0.1] bg-white px-4 py-2.5 text-[14px] font-medium text-[#18181B] shadow-[0_2px_10px_rgba(24,24,27,0.04)] animate-[scan-spring-in_420ms_ease-out_both] sm:text-[15px]"
          style={{ animationDelay: `${index * 70}ms` }}
        >
          {item}
        </span>
      ))}
    </div>
  );
}

function PhotosMoment({
  isFound,
  previewImages,
}: {
  isFound: boolean;
  previewImages: string[];
}) {
  if (!isFound) {
    return (
      <div
        className="mt-10 flex items-center justify-center gap-3 sm:gap-4"
        aria-hidden="true"
      >
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="relative aspect-[4/5] w-20 overflow-hidden rounded-2xl border border-[#18181B]/[0.09] bg-[#F3F1EC] sm:w-28"
          >
            <ShimmerSheen delayMs={i * 210} />
          </div>
        ))}
      </div>
    );
  }

  const visiblePhotos = previewImages.slice(0, 5);
  if (!visiblePhotos.length) {
    return (
      <p className="mt-5 max-w-md text-[15px] leading-relaxed text-[#52525B]">
        You&apos;ll be able to upload your own photos right after confirming
        your profile.
      </p>
    );
  }

  return (
    <div className="mt-9 flex flex-wrap items-center justify-center gap-3 sm:gap-4">
      {visiblePhotos.map((src, index) => (
        <div
          key={src}
          className="aspect-[4/5] w-24 overflow-hidden rounded-2xl border border-[#18181B]/[0.08] bg-[#F3F1EC] shadow-[0_12px_30px_rgba(24,24,27,0.08)] animate-[scan-spring-in_460ms_ease-out_both] sm:w-32"
          style={{ animationDelay: `${index * 85}ms` }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt="Detected business photo"
            className="h-full w-full object-cover"
          />
        </div>
      ))}
    </div>
  );
}

export function DiscoveryList({
  items,
  previewImages = [],
  websiteHost,
  editorialData,
}: {
  items: DiscoveryItem[];
  previewImages?: string[];
  websiteHost?: string | null;
  editorialData?: EditorialScanData;
}) {
  const [activityTick, setActivityTick] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setActivityTick((t) => t + 1);
    }, 3_400);
    return () => window.clearInterval(timer);
  }, []);

  const current = selectStageItem(items);
  if (!current) return null;

  const currentIndex = items.findIndex((item) => item.id === current.id);
  const isFound = current.status === "done";
  const meta = CHAPTER_META[current.id] ?? {
    eyebrow: current.label,
    findingTitle: current.label,
    foundTitle: current.label,
    findingActivities: ["Working on your brand profile…"],
    nextCue: "Continuing…",
    whisper: "",
  };

  let headline = isFound ? meta.foundTitle : meta.findingTitle;
  if (isFound && current.id === "business") {
    headline =
      editorialData?.businessName?.trim() ||
      current.detail?.trim() ||
      meta.foundTitle;
  } else if (isFound && current.id === "images") {
    const count = editorialData?.imageCount ?? previewImages.length;
    headline =
      count > 0
        ? `${count} photo${count === 1 ? "" : "s"} ready for your posts`
        : "Your photography checked";
  }

  const liveActivity = isFound
    ? meta.nextCue
    : meta.findingActivities[activityTick % meta.findingActivities.length];

  return (
    <div
      key={`${current.id}-${isFound ? "found" : "finding"}`}
      className="mx-auto flex min-h-[calc(100dvh-11rem)] w-full max-w-3xl flex-col items-center justify-center px-4 py-8 text-center animate-[scan-reveal-in_420ms_ease-out] motion-reduce:animate-none"
      aria-live="polite"
    >
      {/* Chapter status eyebrow with live pulsing radar dot */}
      <div className="inline-flex items-center gap-2.5 text-[13px] font-medium text-[#71717A]">
        {isFound ? (
          <>
            <span className="inline-flex size-5 items-center justify-center rounded-full bg-[#DCFCE7] text-[#15803D] animate-[scan-spring-in_320ms_ease-out_both]">
              <Check size={12} weight="bold" aria-hidden="true" />
            </span>
            <span className="text-[#15803D]">{meta.eyebrow} found</span>
          </>
        ) : (
          <>
            <LivePulseDot tone="accent" />
            <span>{meta.eyebrow}</span>
          </>
        )}
      </div>

      {/* Single hero editorial headline */}
      <h1 className="mt-4 max-w-2xl font-serif text-[clamp(2.25rem,5.2vw,3.75rem)] font-normal leading-[1.06] tracking-[-0.02em] text-[#18181B]">
        {headline}
      </h1>

      {/* Chapter-specific living scan visual or revealed data */}
      {current.id === "style" ? (
        <BrandStyleMoment
          isFound={isFound}
          colours={editorialData?.colours ?? []}
          fonts={editorialData?.fonts ?? []}
          logoUrl={editorialData?.logoUrl}
          detail={current.detail}
        />
      ) : current.id === "business" ? (
        <BusinessMoment
          isFound={isFound}
          websiteHost={websiteHost}
          shortDescription={editorialData?.shortDescription}
        />
      ) : current.id === "offerings" ? (
        <OfferingsMoment
          isFound={isFound}
          offerings={editorialData?.offerings ?? []}
          detail={current.detail}
        />
      ) : current.id === "images" ? (
        <PhotosMoment isFound={isFound} previewImages={previewImages} />
      ) : null}

      {/* Always-live activity cue + 4 minimal chapter progression dots */}
      <div className="mt-11 flex flex-col items-center gap-4">
        <div
          key={liveActivity}
          className="inline-flex items-center gap-2 rounded-full border border-[#18181B]/[0.08] bg-white/90 px-3.5 py-1.5 text-[12.5px] font-medium text-[#52525B] shadow-[0_2px_8px_rgba(24,24,27,0.03)] animate-[scan-reveal-in_300ms_ease-out]"
        >
          <LivePulseDot tone={isFound ? "muted" : "accent"} />
          <span>{liveActivity}</span>
        </div>

        <div
          className="flex items-center justify-center gap-2"
          aria-hidden="true"
        >
          {items.map((item, idx) => {
            const isCurrent = idx === currentIndex;
            const isDone = item.status === "done" && !isCurrent;
            return (
              <span
                key={item.id}
                className={
                  isCurrent
                    ? "h-1.5 w-6 rounded-full bg-[#EA5837] transition-all duration-300"
                    : isDone
                      ? "size-1.5 rounded-full bg-[#18181B] transition-all duration-300"
                      : "size-1.5 rounded-full bg-[#18181B]/15 transition-all duration-300"
                }
              />
            );
          })}
        </div>
      </div>

      {/* Quiet contextual whisper */}
      {meta.whisper ? (
        <p className="mt-6 max-w-md text-[13px] leading-relaxed text-[#71717A]">
          {meta.whisper}
        </p>
      ) : null}
    </div>
  );
}
