"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Globe, LoaderCircle } from "lucide-react";
import {
  marketingEvents,
  trackMarketingEvent,
} from "@/lib/marketing/analytics";

type Variant = "hero" | "cta" | "compact";

type Props = {
  variant?: Variant;
  ctaLabel?: string;
  placeholder?: string;
  source?: string;
  eventName?: string;
  className?: string;
};

export function HeroWebsiteInput({
  variant = "hero",
  ctaLabel = "Generate My Content",
  placeholder = "yourbusiness.com",
  source = "marketing",
  eventName = marketingEvents.websiteSubmit,
  className = "",
}: Props) {
  const router = useRouter();
  const [website, setWebsite] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    const value = website.trim();
    if (value.length < 3) return;

    setError(null);
    setLoading(true);
    trackMarketingEvent(eventName, { source, variant });

    try {
      const response = await fetch("/api/onboarding/quick-scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ website: value }),
      });
      const payload = (await response.json()) as {
        error?: string;
        claimToken?: string;
      };

      if (response.ok && payload.claimToken) {
        try {
          window.sessionStorage.setItem(
            "brandforge_onboarding_claim",
            payload.claimToken,
          );
        } catch {
          // ignore
        }
        trackMarketingEvent(marketingEvents.websiteSubmitSuccess, {
          source,
          variant,
        });
        router.push(
          `/signup?onboardingClaim=${encodeURIComponent(payload.claimToken)}`,
        );
        return;
      }

      // Fallback: still enter signup with website context if scan is unavailable.
      trackMarketingEvent(marketingEvents.websiteSubmitError, {
        source,
        variant,
        status: response.status,
      });
      router.push(`/signup?website=${encodeURIComponent(value)}`);
    } catch {
      trackMarketingEvent(marketingEvents.websiteSubmitError, {
        source,
        variant,
      });
      router.push(`/signup?website=${encodeURIComponent(value)}`);
    } finally {
      setLoading(false);
    }
  }

  const isCta = variant === "cta";
  const isCompact = variant === "compact";

  return (
    <div className={className}>
      <form
        onSubmit={onSubmit}
        className={
          isCta
            ? "flex w-full flex-col gap-3 sm:flex-row sm:items-center"
            : "flex w-full max-w-xl flex-col gap-3 sm:flex-row sm:items-center"
        }
      >
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">Website</span>
          <Globe
            aria-hidden="true"
            size={16}
            className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#a0958c]"
          />
          <input
            className="pub-input pl-11"
            type="text"
            inputMode="url"
            autoComplete="url"
            name="website"
            placeholder={placeholder}
            value={website}
            onChange={(event) => setWebsite(event.target.value)}
            disabled={loading}
            required
          />
        </label>
        <button
          type="submit"
          className="pub-btn-primary shrink-0 whitespace-nowrap"
          disabled={loading || website.trim().length < 3}
        >
          {loading ? (
            <>
              <LoaderCircle size={17} className="animate-spin" /> Working…
            </>
          ) : (
            <>
              {ctaLabel}
              <ArrowRight size={17} aria-hidden="true" />
            </>
          )}
        </button>
      </form>
      {error && (
        <p className="mt-2 text-sm font-medium text-[#c2410c]" role="alert">
          {error}
        </p>
      )}
      {!isCompact && (
        <p className="mt-3 text-xs text-[#8a7f76]">
          No credit card required to start. We&apos;ll learn your brand from
          your website.
        </p>
      )}
    </div>
  );
}
