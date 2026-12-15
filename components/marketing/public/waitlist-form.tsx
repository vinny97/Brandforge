"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Globe,
  Loader2,
  Mail,
} from "lucide-react";
import {
  getLaunchCountdown,
  launchConfig,
  type LaunchCountdown,
} from "@/lib/config/launch";
import {
  marketingEvents,
  trackMarketingEvent,
} from "@/lib/marketing/analytics";

export function LaunchCountdownStrip() {
  const [countdown, setCountdown] = useState<LaunchCountdown | null>(null);

  useEffect(() => {
    const update = () => setCountdown(getLaunchCountdown(new Date()));
    update();
    const timer = window.setInterval(update, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  if (countdown?.isLaunched) {
    return (
      <div className="inline-flex items-center gap-2 rounded-full border border-[rgba(243,106,74,0.25)] bg-[rgba(255,252,248,0.88)] px-4 py-2 text-sm font-semibold text-[#392A34]">
        <span className="size-2 rounded-full bg-[#F36A4A]" aria-hidden="true" />
        BrandForge is live now
      </div>
    );
  }

  const cells = [
    { label: "Days", value: countdown ? String(countdown.days).padStart(2, "0") : "14" },
    { label: "Hours", value: countdown ? String(countdown.hours).padStart(2, "0") : "00" },
    { label: "Minutes", value: countdown ? String(countdown.minutes).padStart(2, "0") : "00" },
  ];

  return (
    <div
      className="inline-flex flex-wrap items-center justify-center gap-2.5 sm:gap-3"
      aria-label={`Countdown to launch on ${launchConfig.launchDateLabel}`}
    >
      {cells.map((cell) => (
        <div
          key={cell.label}
          className="min-w-[4.75rem] rounded-2xl border border-[rgba(106,75,88,0.14)] bg-[rgba(255,252,248,0.86)] px-3.5 py-2.5 text-center shadow-[0_10px_28px_rgba(89,55,70,0.06)] backdrop-blur"
        >
          <div className="pub-serif text-2xl text-[#392A34] sm:text-3xl">
            {cell.value}
          </div>
          <div className="mt-0.5 text-[10px] font-bold uppercase tracking-[0.12em] text-[#9a8790]">
            {cell.label}
          </div>
        </div>
      ))}
    </div>
  );
}

export function WaitlistForm({
  source = "waitlist_page",
}: {
  source?: string;
}) {
  const [email, setEmail] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    alreadyJoined: boolean;
    message: string;
  } | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError("Please enter your email address.");
      return;
    }

    setSubmitting(true);
    trackMarketingEvent(marketingEvents.waitlistSubmit, { source });

    try {
      const response = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: trimmedEmail,
          websiteUrl: websiteUrl.trim() || undefined,
          businessName: businessName.trim() || undefined,
          source,
        }),
      });

      const payload = (await response.json().catch(() => null)) as {
        ok?: boolean;
        alreadyJoined?: boolean;
        message?: string;
        error?: string;
      } | null;

      if (!response.ok || !payload?.ok) {
        const message =
          payload?.error ??
          "We could not save your waitlist spot right now. Please try again.";
        setError(message);
        trackMarketingEvent(marketingEvents.waitlistSubmitError, {
          source,
          status: response.status,
        });
        return;
      }

      setResult({
        alreadyJoined: Boolean(payload.alreadyJoined),
        message:
          payload.message ??
          "You're on the waitlist! We'll email you before public launch.",
      });
      trackMarketingEvent(marketingEvents.waitlistSubmitSuccess, {
        source,
        alreadyJoined: Boolean(payload.alreadyJoined),
      });
    } catch {
      setError("Network error — please check your connection and try again.");
      trackMarketingEvent(marketingEvents.waitlistSubmitError, {
        source,
        reason: "network",
      });
    } finally {
      setSubmitting(false);
    }
  }

  if (result) {
    return (
      <div
        role="status"
        className="pub-card border-[rgba(243,106,74,0.28)] bg-[rgba(255,252,248,0.94)] p-6 text-left sm:p-8"
      >
        <div className="inline-flex size-11 items-center justify-center rounded-full bg-[#fff1e8] text-[#F36A4A]">
          <CheckCircle2 size={24} aria-hidden="true" />
        </div>
        <h2 className="pub-serif mt-4 text-2xl text-[#392A34] sm:text-3xl">
          {result.alreadyJoined
            ? "You're already on the list."
            : "Your Founding Member spot is reserved."}
        </h2>
        <p className="mt-2.5 text-sm leading-6 text-[#74606A] sm:text-base">
          {result.message}
        </p>
        <div className="mt-5 rounded-2xl border border-[rgba(106,75,88,0.12)] bg-[#fff8f3] p-4 text-sm text-[#392A34]">
          <p className="font-semibold">What happens next</p>
          <ul className="mt-2 space-y-1.5 text-xs leading-5 text-[#74606A] sm:text-sm">
            <li>
              • Public launch is set for{" "}
              <strong className="text-[#392A34]">
                {launchConfig.launchDateLabel}
              </strong>
              .
            </li>
            <li>
              • Waitlist members get an invite{" "}
              <strong className="text-[#392A34]">24 hours early</strong> with
              the Founding Member 40%-off-for-life offer.
            </li>
            {websiteUrl.trim() ? (
              <li>
                • We noted{" "}
                <strong className="text-[#392A34]">{websiteUrl.trim()}</strong>{" "}
                so we can prepare sample posts for your brand.
              </li>
            ) : null}
          </ul>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="pub-card bg-[rgba(255,252,248,0.92)] p-6 text-left sm:p-8"
    >
      <div className="space-y-4">
        <div>
          <label
            htmlFor="waitlist-email"
            className="block text-xs font-bold uppercase tracking-[0.1em] text-[#74606A]"
          >
            Work email <span className="text-[#F36A4A]">*</span>
          </label>
          <div className="relative mt-1.5">
            <Mail
              size={16}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#9a8790]"
              aria-hidden="true"
            />
            <input
              id="waitlist-email"
              name="email"
              type="email"
              required
              autoComplete="email"
              placeholder="you@yourbusiness.co.uk"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="w-full rounded-2xl border border-[rgba(106,75,88,0.18)] bg-white/90 py-3 pl-10 pr-4 text-base text-[#392A34] placeholder:text-[#9a8790] focus:border-[#F36A4A] focus:outline-none focus:ring-4 focus:ring-[rgba(243,106,74,0.12)] sm:text-sm"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="waitlist-website"
            className="block text-xs font-bold uppercase tracking-[0.1em] text-[#74606A]"
          >
            Business website{" "}
            <span className="font-normal normal-case tracking-normal text-[#9a8790]">
              (optional — get 2 free sample posts on launch day)
            </span>
          </label>
          <div className="relative mt-1.5">
            <Globe
              size={16}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#9a8790]"
              aria-hidden="true"
            />
            <input
              id="waitlist-website"
              name="websiteUrl"
              type="url"
              autoComplete="url"
              placeholder="yourbusiness.co.uk"
              value={websiteUrl}
              onChange={(event) => setWebsiteUrl(event.target.value)}
              className="w-full rounded-2xl border border-[rgba(106,75,88,0.18)] bg-white/90 py-3 pl-10 pr-4 text-base text-[#392A34] placeholder:text-[#9a8790] focus:border-[#F36A4A] focus:outline-none focus:ring-4 focus:ring-[rgba(243,106,74,0.12)] sm:text-sm"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="waitlist-business"
            className="block text-xs font-bold uppercase tracking-[0.1em] text-[#74606A]"
          >
            Business name{" "}
            <span className="font-normal normal-case tracking-normal text-[#9a8790]">
              (optional)
            </span>
          </label>
          <div className="relative mt-1.5">
            <Building2
              size={16}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#9a8790]"
              aria-hidden="true"
            />
            <input
              id="waitlist-business"
              name="businessName"
              type="text"
              autoComplete="organization"
              placeholder="e.g. North Roast Coffee"
              value={businessName}
              onChange={(event) => setBusinessName(event.target.value)}
              className="w-full rounded-2xl border border-[rgba(106,75,88,0.18)] bg-white/90 py-3 pl-10 pr-4 text-base text-[#392A34] placeholder:text-[#9a8790] focus:border-[#F36A4A] focus:outline-none focus:ring-4 focus:ring-[rgba(243,106,74,0.12)] sm:text-sm"
            />
          </div>
        </div>

        {error ? (
          <p
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50/90 px-3.5 py-2.5 text-sm font-medium text-red-700"
          >
            {error}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={submitting}
          className="pub-btn-primary w-full"
        >
          {submitting ? (
            <>
              <Loader2 size={16} className="animate-spin" aria-hidden="true" />
              Saving your spot...
            </>
          ) : (
            <>
              Claim my Founding Member spot
              <ArrowRight size={16} aria-hidden="true" />
            </>
          )}
        </button>

        <p className="text-center text-xs text-[#9a8790]">
          No card required. One early-access email when we open on{" "}
          {launchConfig.launchDateLabel}.
        </p>
      </div>
    </form>
  );
}
