"use client";

import {
  Check,
  Globe,
  ImageIcon,
  Palette,
  ShoppingBag,
  Tag,
} from "lucide-react";
import type { DiscoveryItem } from "@/components/onboarding/discovery-list";
import { cn } from "@/lib/utils";

const EDITORIAL_PHOTO_TONES = [
  "bg-[#EFEAE2]",
  "bg-[#E7E2D8]",
  "bg-[#F3ECE2]",
  "bg-[#E4E7E2]",
  "bg-[#EDE5DD]",
  "bg-[#E3E6EA]",
  "bg-[#F0E8DE]",
  "bg-[#E8E3DC]",
];

export function ScanStepVisual({
  item,
  previewImages = [],
  websiteHost,
}: {
  item: DiscoveryItem;
  previewImages?: string[];
  websiteHost?: string | null;
}) {
  const done = item.status === "done";
  switch (item.id) {
    case "style":
      return <StyleVisual done={done} />;
    case "offerings":
      return <OfferingsVisual item={item} done={done} />;
    case "images":
      return <ImagesVisual done={done} previewImages={previewImages} />;
    case "business":
    default:
      return (
        <BusinessVisual
          item={item}
          done={done}
          websiteHost={websiteHost}
        />
      );
  }
}

function ConfirmedPill({ done }: { done: boolean }) {
  if (!done) return null;
  return (
    <span
      className="absolute right-0 top-0 inline-flex items-center gap-1 rounded-full border border-[#246B45]/15 bg-[#EAF6EE] px-2 py-0.5 text-[10px] font-medium text-[#246B45] animate-[onboarding-scan-pop_280ms_ease-out_both] motion-reduce:animate-none"
      aria-hidden="true"
    >
      <Check size={10} strokeWidth={2.75} />
      Found
    </span>
  );
}

function BusinessVisual({
  item,
  done,
  websiteHost,
}: {
  item: DiscoveryItem;
  done: boolean;
  websiteHost?: string | null;
}) {
  const businessName = done && item.detail ? item.detail : null;
  const displayHost = websiteHost?.replace(/^www\./i, "") || "your-website.com";

  return (
    <div className="relative mx-auto h-[8.5rem] w-full max-w-[20rem] pt-1">
      <div className="relative overflow-hidden rounded-xl border border-[#18181B]/[0.09] bg-[#FFFFFF]">
        {/* Browser chrome */}
        <div className="flex items-center gap-1.5 border-b border-[#18181B]/[0.07] bg-[#FAF9F7] px-3 py-2">
          <span className="size-1.5 rounded-full bg-[#18181B]/15" />
          <span className="size-1.5 rounded-full bg-[#18181B]/15" />
          <span className="size-1.5 rounded-full bg-[#18181B]/15" />
          <span className="ml-1.5 flex h-4 flex-1 items-center gap-1.5 rounded-md bg-[#F3F1EC] px-2 text-[10px] font-medium text-[#71717A]">
            <Globe size={9} aria-hidden="true" className="shrink-0" />
            <span className="truncate">{displayHost}</span>
          </span>
        </div>

        {/* Page editorial preview */}
        <div className="space-y-2.5 px-4 pb-4 pt-3.5 text-left">
          <div className="flex items-center gap-2.5">
            <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-[#FFF3EF] text-[#EA5837]">
              <Globe size={14} aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-semibold tracking-[-0.015em] text-[#18181B]">
                {businessName || "Reading your homepage"}
              </p>
              <p className="text-[11px] text-[#71717A]">
                {businessName ? "Brand identity captured" : "Positioning & story"}
              </p>
            </div>
          </div>

          <div className="space-y-1.5 pt-0.5">
            <span className="block h-1.5 w-[86%] rounded-full bg-[#18181B]/[0.08]" />
            <span className="block h-1.5 w-[64%] rounded-full bg-[#18181B]/[0.06]" />
            <span className="block h-1.5 w-[44%] rounded-full bg-[#18181B]/[0.05]" />
          </div>
        </div>

        {/* Subtle editorial reading beam */}
        {!done ? (
          <div className="pointer-events-none absolute inset-x-0 top-8 bottom-0 overflow-hidden">
            <div className="h-10 w-full animate-[onboarding-scan-sweep_2.4s_ease-in-out_infinite] bg-gradient-to-b from-transparent via-[#EA5837]/[0.12] to-transparent motion-reduce:animate-none" />
          </div>
        ) : null}
      </div>

      <ConfirmedPill done={done} />
    </div>
  );
}

function StyleVisual({ done }: { done: boolean }) {
  const swatches = [
    { hex: "#18181B", label: "Ink" },
    { hex: "#EA5837", label: "Accent" },
    { hex: "#E9DFD3", label: "Warm" },
    { hex: "#F3F1EC", label: "Paper" },
  ];

  return (
    <div className="relative mx-auto flex h-[8.5rem] w-full max-w-[20rem] items-center justify-center gap-3 pt-1">
      {/* Typography specimen card */}
      <div className="flex h-[6.5rem] w-[7.25rem] flex-col justify-between rounded-xl border border-[#18181B]/[0.09] bg-[#18181B] p-3 text-left text-white animate-[onboarding-scan-pop_360ms_ease-out_both] motion-reduce:animate-none">
        <span className="text-[10px] font-medium text-white/55">
          Type &amp; voice
        </span>
        <div>
          <p className="font-serif text-[2rem] leading-none tracking-tight text-white">
            Aa
          </p>
          <p className="mt-1 text-[10px] text-white/60">Headline · Body</p>
        </div>
      </div>

      {/* Swatch studio strip */}
      <div className="grid flex-1 grid-cols-2 gap-2">
        {swatches.map((swatch, index) => (
          <div
            key={swatch.hex}
            className="flex items-center gap-2 rounded-lg border border-[#18181B]/[0.08] bg-[#FFFFFF] px-2 py-2 animate-[onboarding-scan-pop_360ms_ease-out_both] motion-reduce:animate-none"
            style={{ animationDelay: `${70 + index * 60}ms` }}
          >
            <span
              className="size-5 shrink-0 rounded-md border border-[#18181B]/10"
              style={{ backgroundColor: swatch.hex }}
            />
            <span className="truncate text-[10px] font-medium text-[#52525B]">
              {swatch.label}
            </span>
          </div>
        ))}
      </div>

      <ConfirmedPill done={done} />
    </div>
  );
}

function OfferingsVisual({
  item,
  done,
}: {
  item: DiscoveryItem;
  done: boolean;
}) {
  const labels =
    done && item.detail
      ? item.detail
          .split(/[,·]/)
          .map((part) => part.trim())
          .filter(Boolean)
          .slice(0, 3)
      : [];

  return (
    <div className="relative mx-auto flex h-[8.5rem] w-full max-w-[20rem] flex-col justify-center gap-2 pt-1 text-left">
      {[0, 1, 2].map((index) => {
        const label = labels[index];
        return (
          <div
            key={index}
            className="flex items-center gap-2.5 rounded-xl border border-[#18181B]/[0.09] bg-[#FFFFFF] px-3 py-2 animate-[onboarding-scan-pop_340ms_ease-out_both] motion-reduce:animate-none"
            style={{ animationDelay: `${index * 75}ms` }}
          >
            <span className="grid size-6 shrink-0 place-items-center rounded-md bg-[#FFF3EF] text-[#EA5837]">
              {index === 0 ? (
                <ShoppingBag size={12} aria-hidden="true" />
              ) : (
                <Tag size={12} aria-hidden="true" />
              )}
            </span>
            {done && label ? (
              <>
                <p className="min-w-0 flex-1 truncate text-xs font-medium text-[#18181B]">
                  {label}
                </p>
                <Check
                  size={12}
                  className="shrink-0 text-[#246B45]"
                  strokeWidth={2.5}
                  aria-hidden="true"
                />
              </>
            ) : (
              <div className="flex flex-1 items-center gap-2">
                <span
                  className="h-1.5 rounded-full bg-[#18181B]/[0.09]"
                  style={{ width: `${70 - index * 14}%` }}
                />
              </div>
            )}
          </div>
        );
      })}
      <ConfirmedPill done={done} />
    </div>
  );
}

function ImagesVisual({
  done,
  previewImages,
}: {
  done: boolean;
  previewImages: string[];
}) {
  const images = previewImages.filter(Boolean).slice(0, 8);
  return (
    <div className="relative mx-auto h-[8.5rem] w-full max-w-[20rem] pt-1">
      <div className="grid h-full grid-cols-4 grid-rows-2 gap-1.5">
        {EDITORIAL_PHOTO_TONES.map((tone, index) => {
          const source = images[index];
          return (
            <div
              key={index}
              className="relative overflow-hidden rounded-lg border border-[#18181B]/[0.08] bg-[#F3F1EC] animate-[onboarding-scan-pop_340ms_ease-out_both] motion-reduce:animate-none"
              style={{ animationDelay: `${index * 40}ms` }}
            >
              {source ? (
                <img
                  src={source}
                  alt=""
                  className="size-full object-cover"
                  loading="lazy"
                />
              ) : (
                <div className={cn("size-full", tone)}>
                  {index === 0 ? (
                    <span className="grid size-full place-items-center text-[#71717A]/60">
                      <ImageIcon size={14} aria-hidden="true" />
                    </span>
                  ) : null}
                </div>
              )}
              {!source && !done ? (
                <div className="pointer-events-none absolute inset-0 animate-[onboarding-shimmer_2.2s_linear_infinite] bg-[linear-gradient(110deg,transparent_25%,rgba(255,255,255,0.65)_50%,transparent_75%)] bg-[length:220%_100%] motion-reduce:animate-none" />
              ) : null}
            </div>
          );
        })}
      </div>
      <ConfirmedPill done={done} />
    </div>
  );
}

/** Small step icon used beside the current step label. */
export function DiscoveryStepIcon({
  id,
  done,
}: {
  id: string;
  done: boolean;
}) {
  const Icon =
    id === "style"
      ? Palette
      : id === "offerings"
        ? ShoppingBag
        : id === "images"
          ? ImageIcon
          : Globe;
  return (
    <span
      className={cn(
        "grid size-8 shrink-0 place-items-center rounded-lg border",
        done
          ? "border-[#246B45]/15 bg-[#EAF6EE] text-[#246B45]"
          : "border-[#EA5837]/15 bg-[#FFF3EF] text-[#EA5837]",
      )}
      aria-hidden="true"
    >
      <Icon size={15} />
    </span>
  );
}
