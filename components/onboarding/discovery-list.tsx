"use client";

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
    whisper: string;
  }
> = {
  style: {
    eyebrow: "Brand style",
    findingTitle: "Finding your brand style…",
    foundTitle: "Your brand style",
    whisper:
      "We lock in your colours and look once so every post feels unmistakably yours.",
  },
  business: {
    eyebrow: "Your business",
    findingTitle: "Getting to know your business…",
    foundTitle: "Business profile ready",
    whisper:
      "Built directly from your public website — you review and edit everything next.",
  },
  offerings: {
    eyebrow: "What you offer",
    findingTitle: "Learning what you offer…",
    foundTitle: "Your core offerings",
    whisper:
      "Every caption and idea is anchored in the real products and services you sell.",
  },
  images: {
    eyebrow: "Your photography",
    findingTitle: "Selecting your best photos…",
    foundTitle: "Real photos ready",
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
        className="mt-10 flex items-center justify-center gap-3 sm:gap-4"
        aria-hidden="true"
      >
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="size-14 animate-pulse rounded-2xl border border-[#18181B]/[0.09] bg-white/80 sm:size-16"
            style={{ animationDelay: `${i * 180}ms` }}
          />
        ))}
      </div>
    );
  }

  return (
    <div className="mt-9 flex flex-col items-center gap-6">
      {logoUrl ? (
        <div className="flex h-16 max-w-[200px] items-center justify-center rounded-2xl border border-[#18181B]/[0.08] bg-white px-5 py-3 shadow-[0_6px_20px_rgba(24,24,27,0.04)]">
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
              className="flex flex-col items-center gap-2 animate-[scan-reveal-in_420ms_ease-out_both]"
              style={{ animationDelay: `${index * 70}ms` }}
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
      <div className="mt-8 flex flex-col items-center gap-3">
        {websiteHost ? (
          <span className="rounded-full border border-[#18181B]/[0.09] bg-white px-4 py-1.5 text-sm font-medium text-[#52525B]">
            {websiteHost}
          </span>
        ) : null}
        <div
          className="mt-2 h-2 w-40 animate-pulse rounded-full bg-[#18181B]/[0.07]"
          aria-hidden="true"
        />
      </div>
    );
  }

  return (
    <div className="mt-5 flex flex-col items-center gap-4">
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
        className="mt-10 flex flex-wrap items-center justify-center gap-2.5"
        aria-hidden="true"
      >
        {[88, 112, 96, 104].map((width, i) => (
          <span
            key={i}
            className="h-10 animate-pulse rounded-xl border border-[#18181B]/[0.08] bg-white/80"
            style={{ width: `${width}px`, animationDelay: `${i * 140}ms` }}
          />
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
          className="rounded-xl border border-[#18181B]/[0.1] bg-white px-4 py-2.5 text-[14px] font-medium text-[#18181B] shadow-[0_2px_10px_rgba(24,24,27,0.04)] animate-[scan-reveal-in_380ms_ease-out_both] sm:text-[15px]"
          style={{ animationDelay: `${index * 65}ms` }}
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
            className="aspect-[4/5] w-20 animate-pulse rounded-2xl border border-[#18181B]/[0.08] bg-white/80 sm:w-28"
            style={{ animationDelay: `${i * 150}ms` }}
          />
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
          className="aspect-[4/5] w-24 overflow-hidden rounded-2xl border border-[#18181B]/[0.08] bg-[#F3F1EC] shadow-[0_12px_30px_rgba(24,24,27,0.08)] animate-[scan-reveal-in_440ms_ease-out_both] sm:w-32"
          style={{ animationDelay: `${index * 80}ms` }}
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
  const current = selectStageItem(items);
  if (!current) return null;

  const isFound = current.status === "done";
  const meta = CHAPTER_META[current.id] ?? {
    eyebrow: current.label,
    findingTitle: current.label,
    foundTitle: current.label,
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

  return (
    <div
      key={`${current.id}-${isFound ? "found" : "finding"}`}
      className="mx-auto flex min-h-[calc(100dvh-11rem)] w-full max-w-3xl flex-col items-center justify-center px-4 py-8 text-center animate-[scan-reveal-in_420ms_ease-out] motion-reduce:animate-none"
      aria-live="polite"
    >
      {/* Quiet chapter status eyebrow — no progress bars, no step counters */}
      <div className="inline-flex items-center gap-2 text-[13px] font-medium text-[#71717A]">
        {isFound ? (
          <>
            <span className="inline-flex size-5 items-center justify-center rounded-full bg-[#DCFCE7] text-[#15803D]">
              <Check size={12} weight="bold" aria-hidden="true" />
            </span>
            <span className="text-[#15803D]">{meta.eyebrow} found</span>
          </>
        ) : (
          <>
            <span
              className="size-2 animate-pulse rounded-full bg-[#EA5837]"
              aria-hidden="true"
            />
            <span>{meta.eyebrow}</span>
          </>
        )}
      </div>

      {/* Single hero editorial headline */}
      <h1 className="mt-4 max-w-2xl font-serif text-[clamp(2.25rem,5.2vw,3.75rem)] font-normal leading-[1.06] tracking-[-0.02em] text-[#18181B]">
        {headline}
      </h1>

      {/* Chapter-specific real data showcase */}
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

      {/* Quiet contextual whisper — never a boxed tip card */}
      {meta.whisper ? (
        <p className="mt-12 max-w-md text-[13px] leading-relaxed text-[#71717A]">
          {meta.whisper}
        </p>
      ) : null}
    </div>
  );
}
