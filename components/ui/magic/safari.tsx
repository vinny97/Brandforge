"use client";

import type { ReactNode } from "react";
import { Globe, Lock } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Magic UI Safari browser frame — showcases the customer's actual website
 * screenshot inside a refined macOS Safari window with real URL bar & favicon.
 */
export function Safari({
  url,
  imageSrc,
  faviconUrl,
  className,
  children,
}: {
  url?: string | null;
  imageSrc?: string | null;
  faviconUrl?: string | null;
  className?: string;
  children?: ReactNode;
}) {
  const displayUrl = (url || "yourwebsite.com")
    .replace(/^https?:\/\//i, "")
    .replace(/\/$/, "");

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-2xl border border-[#18181B]/[0.1] bg-white shadow-[0_12px_36px_rgba(24,24,27,0.06)]",
        className,
      )}
    >
      {/* Safari top chrome */}
      <div className="flex items-center gap-3 border-b border-[#18181B]/[0.07] bg-[#FAF9F7] px-3.5 py-2.5">
        <div className="flex items-center gap-1.5" aria-hidden="true">
          <span className="size-2.5 rounded-full bg-[#E5E2DC]" />
          <span className="size-2.5 rounded-full bg-[#E5E2DC]" />
          <span className="size-2.5 rounded-full bg-[#E5E2DC]" />
        </div>

        <div className="mx-auto flex min-w-0 max-w-[300px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#18181B]/[0.08] bg-white px-2.5 py-1 text-[11px] font-medium text-[#52525B]">
          {faviconUrl ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={faviconUrl}
              alt=""
              className="size-3.5 shrink-0 rounded-sm object-contain"
            />
          ) : (
            <Lock size={10} className="shrink-0 text-[#71717A]" aria-hidden="true" />
          )}
          <span className="truncate">{displayUrl}</span>
        </div>

        <div className="w-8 shrink-0" aria-hidden="true" />
      </div>

      {/* Browser viewport */}
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#F5F3EE]">
        {imageSrc ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={imageSrc}
            alt={`Website preview of ${displayUrl}`}
            className="size-full object-cover object-top transition-opacity duration-500"
          />
        ) : children ? (
          children
        ) : (
          <div className="flex size-full flex-col items-center justify-center gap-3 p-6 text-center">
            <div className="grid size-11 place-items-center rounded-xl border border-[#18181B]/[0.08] bg-white text-[#52525B] shadow-xs">
              <Globe size={20} />
            </div>
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#18181B]">{displayUrl}</p>
              <p className="text-[11px] text-[#71717A]">
                Reading live website pages &amp; brand signals…
              </p>
            </div>
            <div className="mt-1 flex w-44 flex-col gap-1.5" aria-hidden="true">
              <div className="h-2 w-full animate-pulse rounded-full bg-[#18181B]/[0.07]" />
              <div className="h-2 w-3/4 animate-pulse rounded-full bg-[#18181B]/[0.05]" />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
