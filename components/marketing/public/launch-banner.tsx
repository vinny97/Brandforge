"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, Sparkles, X } from "lucide-react";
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
      aria-label="BrandForge launch announcement"
      className="relative z-[60] border-b border-[rgba(255,248,243,0.14)] bg-[#392A34] text-[#FFF8F3]"
    >
      <div className="pub-shell flex items-center justify-between gap-3 py-2.5 text-xs sm:text-[13px]">
        <div className="flex min-w-0 flex-1 flex-wrap items-center justify-center gap-x-2.5 gap-y-1.5 text-center sm:justify-center">
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[rgba(243,106,74,0.2)] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-[0.08em] text-[#F7B494]">
            <Sparkles size={12} aria-hidden="true" />
            {launchConfig.banner.eyebrow}
          </span>
          <span className="hidden text-[#FFF8F3]/90 md:inline">
            {launchConfig.banner.message}
          </span>
          <span className="text-[#FFF8F3]/90 md:hidden">
            {launchConfig.banner.shortMessage}
          </span>
          <Link
            href={launchConfig.waitlistPath}
            onClick={() =>
              trackMarketingEvent(marketingEvents.launchBannerClick, {
                destination: launchConfig.waitlistPath,
              })
            }
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#F36A4A] px-3 py-1 text-xs font-bold text-[#FFF8F3] transition hover:bg-[#ea5c48]"
          >
            {launchConfig.banner.ctaLabel}
            <ArrowRight size={13} aria-hidden="true" />
          </Link>
        </div>

        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss launch announcement"
          className="grid size-7 shrink-0 place-items-center rounded-full text-[#FFF8F3]/70 transition hover:bg-white/10 hover:text-[#FFF8F3]"
        >
          <X size={15} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
