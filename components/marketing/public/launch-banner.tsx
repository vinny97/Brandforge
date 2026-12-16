"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, X } from "lucide-react";
import { launchConfig } from "@/lib/config/launch";
import {
  marketingEvents,
  trackMarketingEvent,
} from "@/lib/marketing/analytics";

const DISMISS_KEY = "brandforge_launch_banner_dismissed_v1";

export function LaunchBanner() {
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    try {
      if (window.sessionStorage.getItem(DISMISS_KEY) === "1") {
        setDismissed(true);
      }
    } catch {
      // Ignore storage access errors in restricted browsing contexts.
    }
  }, []);

  if (!launchConfig.enabled || dismissed) {
    return null;
  }

  function handleDismiss() {
    setDismissed(true);
    try {
      window.sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // Ignore storage access errors.
    }
  }

  return (
    <div
      role="region"
      aria-label="BrandForge founding rate announcement"
      className="relative z-[60] border-b border-white/10 bg-[#18181B] text-[#FAF9F7]"
    >
      <div className="pub-shell flex items-center justify-between gap-3 py-2 text-xs sm:text-[13px]">
        <div className="flex min-w-0 flex-1 flex-wrap items-center justify-center gap-x-3 gap-y-1 text-center">
          <span className="font-semibold text-[#F3C4B2]">
            {launchConfig.banner.eyebrow}
          </span>
          <span className="hidden text-[#FAF9F7]/85 md:inline">
            {launchConfig.banner.message}
          </span>
          <span className="text-[#FAF9F7]/85 md:hidden">
            {launchConfig.banner.shortMessage}
          </span>
          <Link
            href={launchConfig.waitlistPath}
            onClick={() =>
              trackMarketingEvent(marketingEvents.launchBannerClick, {
                destination: launchConfig.waitlistPath,
              })
            }
            className="inline-flex shrink-0 items-center gap-1 font-semibold text-white underline decoration-[#EA5837] decoration-2 underline-offset-4 transition hover:text-[#F3C4B2]"
          >
            {launchConfig.banner.ctaLabel}
            <ArrowRight size={13} aria-hidden="true" />
          </Link>
        </div>

        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss announcement"
          className="grid size-7 shrink-0 place-items-center rounded-md text-[#FAF9F7]/65 transition hover:bg-white/10 hover:text-white"
        >
          <X size={14} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
