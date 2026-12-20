"use client";

import {
  Check,
  Globe,
  ImageIcon,
  LoaderCircle,
  Palette,
  ShoppingBag,
  Tag,
} from "lucide-react";
import type { DiscoveryItem } from "@/components/onboarding/discovery-list";
import { cn } from "@/lib/utils";

const GENERATED_IMAGE_TILES = [
  "bg-[linear-gradient(135deg,#f6d8c5,#e9a58d)]",
  "bg-[linear-gradient(135deg,#dbe8dc,#9fc0aa)]",
  "bg-[linear-gradient(135deg,#f3e4c8,#d8ba8d)]",
  "bg-[linear-gradient(135deg,#e5def2,#b8a8d4)]",
  "bg-[linear-gradient(135deg,#f6d6d2,#d99a98)]",
  "bg-[linear-gradient(135deg,#d7e5ee,#9ebfd4)]",
  "bg-[linear-gradient(135deg,#efe2ce,#c9ad8c)]",
  "bg-[linear-gradient(135deg,#e6e1d9,#bfb5a7)]",
];

export function ScanStepVisual({
  item,
  previewImages = [],
}: {
  item: DiscoveryItem;
  previewImages?: string[];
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
      return <BusinessVisual item={item} done={done} />;
  }
}

function StatusBadge({ done }: { done: boolean }) {
  return (
    <span
      className={cn(
        "absolute -right-1 -top-1 grid size-8 place-items-center rounded-full border border-white shadow-[0_6px_16px_rgba(23,23,22,0.12)]",
        done
          ? "bg-[#eaf7ee] text-[#2f7046]"
          : "bg-white text-[#e85d35]",
      )}
      aria-hidden="true"
    >
      {done ? (
        <Check size={15} strokeWidth={3} />
      ) : (
        <LoaderCircle size={15} className="animate-spin motion-reduce:animate-none" />
      )}
    </span>
  );
}

function BusinessVisual({
  item,
  done,
}: {
  item: DiscoveryItem;
  done: boolean;
}) {
  const businessName = done && item.detail ? item.detail : null;
  return (
    <div className="relative mx-auto h-[7.75rem] w-full max-w-[17rem]">
      <div className="absolute inset-x-2 top-2 overflow-hidden rounded-xl border border-[#e7e2da] bg-white shadow-[0_12px_28px_rgba(23,23,22,0.07)]">
        <div className="flex items-center gap-1.5 border-b border-[#f0ebe3] bg-[#fbfaf7] px-3 py-2">
          <span className="size-1.5 rounded-full bg-[#e6b0aa]" />
          <span className="size-1.5 rounded-full bg-[#e9cb98]" />
          <span className="size-1.5 rounded-full bg-[#afceb5]" />
          <span className="ml-2 flex h-4 flex-1 items-center gap-1 rounded-full bg-[#f1ece4] px-2 text-[8px] font-medium text-[#8a847c]">
            <Globe size={8} aria-hidden="true" />
            <span className="truncate">yourbusiness.co.uk</span>
          </span>
        </div>
        <div className="space-y-2 px-3.5 pb-4 pt-3 text-left">
          <div className="flex items-center gap-2">
            <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-[#fff1ea] text-[#e85d35]">
              <Globe size={14} aria-hidden="true" />
            </span>
            <p className="min-w-0 flex-1 truncate text-xs font-semibold text-[#171716]">
              {businessName || "Finding your business"}
            </p>
          </div>
          <div className="space-y-1.5">
            <span className="block h-1.5 w-4/5 rounded-full bg-[#ece6de]" />
            <span className="block h-1.5 w-3/5 rounded-full bg-[#f0ebe3]" />
            <span className="block h-1.5 w-2/5 rounded-full bg-[#f3efe8]" />
          </div>
        </div>
      </div>
      {!done ? (
        <div className="pointer-events-none absolute inset-x-2 top-2 h-[5.8rem] overflow-hidden rounded-xl">
          <div className="h-12 w-full animate-[onboarding-scan-sweep_2.1s_ease-in-out_infinite] bg-gradient-to-b from-transparent via-[#e85d35]/20 to-transparent motion-reduce:animate-none" />
        </div>
      ) : null}
      <span className="absolute right-1 top-0">
        <StatusBadge done={done} />
      </span>
    </div>
  );
}

function StyleVisual({ done }: { done: boolean }) {
  const swatches = ["#171716", "#E85D35", "#EAD9C9", "#C9B8A8"];
  return (
    <div className="relative mx-auto flex h-[7.75rem] w-full max-w-[17rem] items-center justify-center gap-3">
      <div className="grid size-[4.4rem] place-items-center rounded-2xl bg-[#171716] text-2xl font-semibold tracking-tight text-white shadow-[0_12px_26px_rgba(23,23,22,0.16)] animate-[onboarding-scan-pop_420ms_ease-out_both] motion-reduce:animate-none">
        Aa
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        {swatches.map((colour, index) => (
          <span
            key={colour}
            className="size-8 rounded-lg border border-black/10 shadow-sm animate-[onboarding-scan-pop_420ms_ease-out_both] motion-reduce:animate-none"
            style={{
              backgroundColor: colour,
              animationDelay: `${90 + index * 70}ms`,
            }}
          />
        ))}
      </div>
      <span className="absolute right-2 top-0">
        <StatusBadge done={done} />
      </span>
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
    <div className="relative mx-auto flex h-[7.75rem] w-full max-w-[17rem] flex-col justify-center gap-1.5 px-2 text-left">
      {[0, 1, 2].map((index) => {
        const label = labels[index];
        return (
          <div
            key={index}
            className="flex items-center gap-2 rounded-xl border border-[#ece7df] bg-white px-3 py-2 shadow-[0_6px_14px_rgba(23,23,22,0.04)] animate-[onboarding-scan-pop_380ms_ease-out_both] motion-reduce:animate-none"
            style={{ animationDelay: `${index * 80}ms` }}
          >
            <span className="grid size-6 shrink-0 place-items-center rounded-lg bg-[#fff6eb] text-[#c27820]">
              {index === 0 ? (
                <ShoppingBag size={12} aria-hidden="true" />
              ) : (
                <Tag size={12} aria-hidden="true" />
              )}
            </span>
            {done && label ? (
              <>
                <p className="min-w-0 flex-1 truncate text-[11px] font-semibold text-[#2a2430]">
                  {label}
                </p>
                <Check
                  size={11}
                  className="shrink-0 text-[#2f7046]"
                  strokeWidth={3}
                  aria-hidden="true"
                />
              </>
            ) : (
              <span
                className="h-1.5 rounded-full bg-[#ece6de]"
                style={{ width: `${72 - index * 16}%` }}
              />
            )}
          </div>
        );
      })}
      <span className="absolute right-2 top-0">
        <StatusBadge done={done} />
      </span>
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
    <div className="relative mx-auto h-[7.75rem] w-full max-w-[17rem] px-4 py-1">
      <div className="grid h-full grid-cols-4 grid-rows-2 gap-1.5">
        {GENERATED_IMAGE_TILES.map((gradient, index) => {
          const source = images[index];
          return (
            <div
              key={index}
              className="relative overflow-hidden rounded-lg border border-white/70 bg-[#f0ebe3] shadow-sm animate-[onboarding-scan-pop_380ms_ease-out_both] motion-reduce:animate-none"
              style={{ animationDelay: `${index * 45}ms` }}
            >
              {source ? (
                <img
                  src={source}
                  alt=""
                  className="size-full object-cover"
                  loading="lazy"
                />
              ) : (
                <div className={cn("size-full", gradient)}>
                  {index === 0 ? (
                    <span className="grid size-full place-items-center text-white/80">
                      <ImageIcon size={15} aria-hidden="true" />
                    </span>
                  ) : null}
                </div>
              )}
              {!source && !done ? (
                <div className="pointer-events-none absolute inset-0 animate-[onboarding-shimmer_2.1s_linear_infinite] bg-[linear-gradient(110deg,transparent_25%,rgba(255,255,255,0.55)_50%,transparent_75%)] bg-[length:220%_100%] motion-reduce:animate-none" />
              ) : null}
            </div>
          );
        })}
      </div>
      <span className="absolute right-2 top-0">
        <StatusBadge done={done} />
      </span>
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
        "grid size-9 shrink-0 place-items-center rounded-xl",
        done ? "bg-[#eaf7ee] text-[#2f7046]" : "bg-[#fff6eb] text-[#c27820]",
      )}
      aria-hidden="true"
    >
      <Icon size={16} />
    </span>
  );
}
