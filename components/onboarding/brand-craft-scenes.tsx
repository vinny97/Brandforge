"use client";

import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

export type BrandVisualContext = {
  name?: string | null;
  industry?: string | null;
  primaryColour?: string | null;
  secondaryColour?: string | null;
  accentColour?: string | null;
  headingFont?: string | null;
  bodyFont?: string | null;
  visualStyle?: string | null;
};

function normalizeHex(value?: string | null, fallback = "#171716"): string {
  if (!value) return fallback;
  const trimmed = value.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed) || /^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    return trimmed.toUpperCase();
  }
  return fallback;
}

export function resolveBrandPalette(brand?: BrandVisualContext) {
  const primary = normalizeHex(brand?.primaryColour, "#171716");
  const accent = normalizeHex(brand?.accentColour, "#E85D35");
  const secondary = normalizeHex(brand?.secondaryColour, "#F2ECE4");
  return {
    primary,
    accent,
    secondary,
    canvas: "#FAF8F5",
  };
}

/**
 * Animated swatch fan showing the user's real brand palette being calibrated.
 */
export function PaletteExtractionScene({
  brand,
  compact = false,
}: {
  brand?: BrandVisualContext;
  compact?: boolean;
}) {
  const palette = resolveBrandPalette(brand);
  const swatches = [
    { label: "Primary", hex: palette.primary, ratio: "52%" },
    { label: "Accent", hex: palette.accent, ratio: "22%" },
    { label: "Surface", hex: palette.secondary, ratio: "18%" },
    { label: "Canvas", hex: palette.canvas, ratio: "8%" },
  ];

  return (
    <div
      className={cn(
        "mx-auto w-full max-w-sm rounded-2xl border border-[#e7e2da] bg-[#fbfaf7] p-4 text-left shadow-[0_8px_24px_rgba(23,23,22,0.04)]",
        compact && "p-3.5",
      )}
    >
      <div className="flex items-center justify-between text-[11px] font-medium text-[#75706a]">
        <span className="uppercase tracking-[0.12em]">Brand Palette</span>
        <span className="font-mono text-[10px] text-[#246b45]">
          AA Contrast Verified
        </span>
      </div>

      <div className="mt-3 grid grid-cols-4 gap-2">
        {swatches.map((swatch, index) => (
          <div
            key={swatch.label}
            className="animate-[onboarding-discovery-in_380ms_ease-out_both] motion-reduce:animate-none"
            style={{ animationDelay: `${index * 110}ms` }}
          >
            <div
              className="h-14 w-full rounded-xl border border-black/10 shadow-inner transition-transform duration-500"
              style={{ backgroundColor: swatch.hex }}
            />
            <p className="mt-1.5 text-[10px] font-semibold text-[#171716]">
              {swatch.label}
            </p>
            <p className="font-mono text-[10px] text-[#7c766f]">{swatch.hex}</p>
          </div>
        ))}
      </div>

      {/* Animated colour balance bar */}
      <div className="mt-3.5 flex h-2 w-full overflow-hidden rounded-full bg-[#ede8e0]">
        {swatches.map((swatch, index) => (
          <div
            key={`${swatch.label}-bar`}
            className="h-full transition-all duration-700 ease-out"
            style={{
              width: swatch.ratio,
              backgroundColor: swatch.hex,
              animationDelay: `${index * 90}ms`,
            }}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * Editorial typography + visual mood specimen for "Creating your brand style".
 */
export function BrandStyleScene({
  brand,
  visualDirection,
}: {
  brand?: BrandVisualContext;
  visualDirection?: string;
}) {
  const palette = resolveBrandPalette(brand);
  const brandName = brand?.name?.trim() || "Your Brand";
  const headingFont = brand?.headingFont?.trim() || "Editorial Sans";
  const bodyFont = brand?.bodyFont?.trim() || "Clean Grotesk";
  const mood =
    brand?.visualStyle?.trim() || visualDirection || "Modern & balanced";

  return (
    <div className="mx-auto w-full max-w-sm rounded-2xl border border-[#e7e2da] bg-[#fbfaf7] p-4 text-left shadow-[0_8px_24px_rgba(23,23,22,0.04)]">
      <div className="flex items-center justify-between text-[11px] font-medium text-[#75706a]">
        <span className="uppercase tracking-[0.12em]">Brand Style System</span>
        <span className="truncate pl-2 text-[10px] font-semibold text-[#171716]">
          {brandName}
        </span>
      </div>

      <div className="mt-3 grid grid-cols-[auto_1fr] items-center gap-3.5 rounded-xl border border-[#ece7df] bg-white p-3.5">
        <div
          className="grid size-14 shrink-0 place-items-center rounded-xl text-2xl font-semibold tracking-tight text-white shadow-sm animate-[onboarding-discovery-in_360ms_ease-out_both] motion-reduce:animate-none"
          style={{ backgroundColor: palette.primary }}
        >
          Aa
        </div>
        <div className="min-w-0 space-y-1">
          <p className="truncate text-sm font-semibold tracking-tight text-[#171716]">
            {headingFont}
          </p>
          <p className="truncate text-xs text-[#6c6760]">
            Body: {bodyFont}
          </p>
          <div className="flex items-center gap-1.5 pt-0.5">
            <span
              className="size-2 rounded-full"
              style={{ backgroundColor: palette.accent }}
            />
            <span className="truncate text-[11px] font-medium text-[#4a4640]">
              {mood}
            </span>
          </div>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-1.5 text-center">
        {["Hierarchy", "Safe margins", "Logo lockup"].map((token, idx) => (
          <div
            key={token}
            className="flex items-center justify-center gap-1 rounded-lg border border-[#ede8e0] bg-white px-2 py-1.5 text-[11px] font-medium text-[#4a4640] animate-[onboarding-discovery-in_320ms_ease-out_both] motion-reduce:animate-none"
            style={{ animationDelay: `${160 + idx * 120}ms` }}
          >
            <Check size={11} className="text-[#246b45]" strokeWidth={2.75} />
            <span>{token}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Shows the offer + audience + commercial goal snapping into a focused creative angle.
 */
export function AudienceAngleScene({
  brand,
  goalLabel,
  offerLabel,
  audienceLabel,
}: {
  brand?: BrandVisualContext;
  goalLabel?: string;
  offerLabel?: string;
  audienceLabel?: string;
}) {
  const palette = resolveBrandPalette(brand);
  const pills = [
    { k: "Focus", v: goalLabel || "Customer enquiries" },
    { k: "Spotlight", v: offerLabel || "Core offering" },
    { k: "Audience", v: audienceLabel || "New customers" },
  ];

  return (
    <div className="mx-auto w-full max-w-sm rounded-2xl border border-[#e7e2da] bg-[#fbfaf7] p-4 text-left shadow-[0_8px_24px_rgba(23,23,22,0.04)]">
      <div className="flex items-center justify-between text-[11px] font-medium text-[#75706a]">
        <span className="uppercase tracking-[0.12em]">Creative Direction</span>
        <span
          className="size-2 rounded-full animate-pulse"
          style={{ backgroundColor: palette.accent }}
        />
      </div>

      <div className="mt-3 space-y-2">
        {pills.map((row, idx) => (
          <div
            key={row.k}
            className="flex items-center justify-between gap-3 rounded-xl border border-[#ece7df] bg-white px-3 py-2 animate-[onboarding-discovery-in_320ms_ease-out_both] motion-reduce:animate-none"
            style={{ animationDelay: `${idx * 120}ms` }}
          >
            <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#847e77]">
              {row.k}
            </span>
            <span className="truncate text-xs font-semibold text-[#171716]">
              {row.v}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Animated 3-post studio artboard strip that reflects real readyCount (0..total).
 */
export function PostArtboardsScene({
  brand,
  readyCount,
  totalCount = 3,
}: {
  brand?: BrandVisualContext;
  readyCount: number;
  totalCount?: number;
}) {
  const palette = resolveBrandPalette(brand);
  const slots = [
    { title: "Post 01", role: "Brand spotlight", format: "4:5 Visual" },
    { title: "Post 02", role: "Audience hook", format: "4:5 Editorial" },
    { title: "Post 03", role: "Motion reel", format: "9:16 Video" },
  ].slice(0, Math.max(1, totalCount));

  return (
    <div className="mx-auto grid w-full max-w-md grid-cols-3 gap-2.5">
      {slots.map((slot, idx) => {
        const isDone = idx < readyCount;
        const isActive = idx === readyCount;
        return (
          <div
            key={slot.title}
            className={cn(
              "relative overflow-hidden rounded-2xl border p-2.5 text-left transition-all duration-500",
              isDone
                ? "border-[#246b45]/35 bg-white shadow-[0_10px_24px_rgba(36,107,69,0.08)]"
                : isActive
                  ? "border-[#e85d35]/45 bg-white shadow-[0_10px_24px_rgba(232,93,53,0.08)]"
                  : "border-[#e7e2da] bg-[#faf8f5]/80 opacity-70",
            )}
          >
            <div
              className={cn(
                "relative flex aspect-[4/5] w-full flex-col justify-between overflow-hidden rounded-xl p-2",
                isDone ? "bg-[#f4f7f5]" : "bg-[#f3efe8]",
              )}
              style={
                isDone
                  ? {
                      background: `linear-gradient(155deg, ${palette.secondary} 0%, #ffffff 100%)`,
                    }
                  : undefined
              }
            >
              {isActive ? (
                <div
                  className="pointer-events-none absolute inset-0 animate-[onboarding-shimmer_2.1s_linear_infinite] bg-[linear-gradient(110deg,transparent_25%,rgba(255,255,255,0.65)_50%,transparent_75%)] bg-[length:220%_100%] motion-reduce:animate-none"
                  aria-hidden
                />
              ) : null}

              <div className="flex items-center justify-between">
                <span
                  className="h-1.5 w-6 rounded-full"
                  style={{
                    backgroundColor: isDone ? palette.primary : "#d5cec4",
                  }}
                />
                {isDone ? (
                  <span className="grid size-4 place-items-center rounded-full bg-[#246b45] text-white">
                    <Check size={10} strokeWidth={3} />
                  </span>
                ) : isActive ? (
                  <span
                    className="size-2 rounded-full animate-pulse"
                    style={{ backgroundColor: palette.accent }}
                  />
                ) : null}
              </div>

              <div className="space-y-1">
                <div
                  className="h-1.5 w-4/5 rounded-full"
                  style={{
                    backgroundColor: isDone ? palette.primary : "#dcd6cc",
                  }}
                />
                <div
                  className="h-1.5 w-3/5 rounded-full"
                  style={{
                    backgroundColor: isDone ? palette.accent : "#e5dfd6",
                  }}
                />
              </div>
            </div>

            <p className="mt-2 truncate text-[11px] font-semibold text-[#171716]">
              {slot.role}
            </p>
            <p className="text-[10px] text-[#7c766f]">
              {isDone ? "Ready" : isActive ? "Designing…" : slot.format}
            </p>
          </div>
        );
      })}
    </div>
  );
}
