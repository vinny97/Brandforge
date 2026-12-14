"use client";

import { useState } from "react";
import { ArrowRight, LoaderCircle, Sparkles } from "lucide-react";

type ScanBusiness = {
  name?: string;
  category?: string;
  description?: string;
  logoUrl?: string;
  colours?: string[];
};

/**
 * Landing CTA: domain-first quick scan before signup (conversion onboarding).
 */
export function DomainOnboardingEntry() {
  const [website, setWebsite] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [business, setBusiness] = useState<ScanBusiness | null>(null);
  const [claimToken, setClaimToken] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setBusiness(null);
    setLoading(true);
    try {
      const response = await fetch("/api/onboarding/quick-scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ website }),
      });
      const payload = (await response.json()) as {
        error?: string;
        claimToken?: string;
        business?: ScanBusiness;
      };
      if (response.status === 404) {
        throw new Error(
          "Website preview is not enabled on this environment yet. You can still create an account and enter your website during setup.",
        );
      }
      if (!response.ok) throw new Error(payload.error ?? "Scan failed.");
      setClaimToken(payload.claimToken ?? null);
      setBusiness(payload.business ?? null);
      if (payload.claimToken) {
        try {
          window.sessionStorage.setItem(
            "brandforge_onboarding_claim",
            payload.claimToken,
          );
        } catch {
          // ignore storage failures
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Scan failed.");
    } finally {
      setLoading(false);
    }
  }

  const signupHref = claimToken
    ? `/signup?onboardingClaim=${encodeURIComponent(claimToken)}`
    : "/signup";
  const loginHref = claimToken
    ? `/login?onboardingClaim=${encodeURIComponent(claimToken)}`
    : "/login";

  return (
    <div className="w-full max-w-xl rounded-[28px] border border-white/15 bg-white/10 p-5 shadow-[0_24px_60px_rgba(0,0,0,.18)] backdrop-blur sm:p-6">
      <p className="text-[11px] font-bold uppercase tracking-[.16em] text-[#ffb39f]">
        See BrandForge in action
      </p>
      <h2 className="mt-2 text-2xl font-semibold tracking-[-.04em] text-white sm:text-3xl">
        See what BrandForge would post for your business.
      </h2>
      <p className="mt-2 text-sm leading-6 text-white/70">
        Enter your website. We&apos;ll find your brand and show a real preview —
        create an account to save it.
      </p>

      {!business ? (
        <form onSubmit={onSubmit} className="mt-5 flex flex-col gap-3 sm:flex-row">
          <input
            type="text"
            inputMode="url"
            autoComplete="url"
            placeholder="yourbusiness.com"
            value={website}
            onChange={(event) => setWebsite(event.target.value)}
            className="h-12 flex-1 rounded-full border border-white/20 bg-white/95 px-5 text-sm text-[#201f29] outline-none ring-[#c9a4df] placeholder:text-[#8a8490] focus:ring-2"
            disabled={loading}
            required
          />
          <button
            type="submit"
            disabled={loading || website.trim().length < 3}
            className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[#ff5c35] px-6 text-sm font-semibold text-white disabled:opacity-60"
          >
            {loading ? (
              <>
                <LoaderCircle size={17} className="animate-spin" /> Scanning…
              </>
            ) : (
              <>
                Build my content plan <ArrowRight size={17} />
              </>
            )}
          </button>
        </form>
      ) : (
        <div className="mt-5 rounded-2xl bg-white p-5 text-[#201f29]">
          <div className="flex items-start gap-4">
            {business.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={business.logoUrl}
                alt=""
                className="size-14 rounded-xl border border-[#ebe6ea] object-contain"
              />
            ) : (
              <span className="grid size-14 place-items-center rounded-xl bg-[#f1e7f8] text-[#794d98]">
                <Sparkles size={22} />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-bold uppercase tracking-[.14em] text-[#9161b0]">
                We found your business
              </p>
              <h3 className="mt-1 text-xl font-semibold tracking-[-.03em]">
                {business.name ?? "Your business"}
              </h3>
              {business.category && (
                <p className="mt-1 text-xs font-semibold text-[#6c6962]">
                  {business.category}
                </p>
              )}
              {business.description && (
                <p className="mt-2 text-sm leading-6 text-[#625f58]">
                  {business.description.slice(0, 220)}
                </p>
              )}
              {!!business.colours?.length && (
                <div className="mt-3 flex gap-1.5">
                  {business.colours.slice(0, 5).map((colour) => (
                    <span
                      key={colour}
                      className="size-5 rounded-full border border-[#ebe6ea]"
                      style={{ background: colour }}
                      title={colour}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
          <p className="mt-4 text-sm text-[#6c6962]">Does this look right?</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <a
              href={signupHref}
              className="inline-flex h-11 items-center gap-2 rounded-full bg-[#201f29] px-5 text-sm font-semibold text-white"
            >
              Yes, continue <ArrowRight size={16} />
            </a>
            <button
              type="button"
              onClick={() => {
                setBusiness(null);
                setClaimToken(null);
                setWebsite("");
              }}
              className="inline-flex h-11 items-center rounded-full border border-[#d8d0d8] bg-white px-5 text-sm font-semibold text-[#4f4550]"
            >
              Wrong website
            </button>
          </div>
          <p className="mt-3 text-xs text-[#8a8490]">
            Create a free account to save this scan and generate your first
            posts.{" "}
            <a
              href={loginHref}
              className="font-semibold text-[#201f29] underline"
            >
              Already have an account? Sign in
            </a>
          </p>
        </div>
      )}

      {error && (
        <p className="mt-3 text-sm font-semibold text-[#ffb39f]">{error}</p>
      )}
    </div>
  );
}
