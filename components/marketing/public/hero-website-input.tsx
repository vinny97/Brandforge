"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  Globe,
  LoaderCircle,
  RotateCcw,
  Sparkles,
} from "lucide-react";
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

type ScannedPreview = {
  claimToken: string;
  normalizedDomain: string;
  business: {
    name: string | null;
    category: string | null;
    description: string | null;
    logoUrl: string | null;
    colours: string[];
  };
};

function validateWebsiteInput(raw: string): {
  valid: boolean;
  normalized?: string;
  error?: string;
} {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: false, error: "Enter your website address to preview." };
  }
  if (/\s/.test(trimmed)) {
    return {
      valid: false,
      error: "Enter a valid website address without spaces (e.g. yourbusiness.com).",
    };
  }
  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  try {
    const parsed = new URL(withProtocol);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return {
        valid: false,
        error: "Enter a valid public website address (e.g. yourbusiness.com).",
      };
    }
    const host = parsed.hostname.toLowerCase();
    if (
      !host ||
      host === "localhost" ||
      !host.includes(".") ||
      !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host) ||
      !/\.[a-z]{2,}$/.test(host)
    ) {
      return {
        valid: false,
        error: "Enter a valid website domain (e.g. yourbusiness.com).",
      };
    }
    return { valid: true, normalized: parsed.toString() };
  } catch {
    return {
      valid: false,
      error: "Enter a valid website address (e.g. yourbusiness.com).",
    };
  }
}

function buildPreviewPosts(preview: ScannedPreview) {
  const brandName = preview.business.name?.trim() || preview.normalizedDomain;
  const category = preview.business.category?.trim() || "Independent business";
  const summary =
    preview.business.description?.trim() ||
    `Consistent, on-brand social posts built from ${preview.normalizedDomain}.`;
  return [
    {
      platform: "Instagram · Feed Post",
      headline: `Why customers choose ${brandName}`,
      caption: `${summary} Built for people looking for ${category.toLowerCase()} they can trust — explore more at ${preview.normalizedDomain}.`,
    },
    {
      platform: "TikTok / Reels · Story Hook",
      headline: `Behind the scenes at ${brandName}`,
      caption: `What makes ${brandName} different? Real work, real results, and a clear next step for new customers.`,
    },
  ];
}

export function HeroWebsiteInput({
  variant = "hero",
  ctaLabel = "Preview my brand",
  placeholder = "yourbusiness.com",
  source = "marketing",
  eventName = marketingEvents.websiteSubmit,
  className = "",
}: Props) {
  const router = useRouter();
  const [website, setWebsite] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<ScannedPreview | null>(null);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    const check = validateWebsiteInput(website);
    if (!check.valid || !check.normalized) {
      setError(check.error ?? "Enter a valid website address.");
      return;
    }

    setError(null);
    setPreview(null);
    setLoading(true);
    trackMarketingEvent(eventName, { source, variant });

    try {
      const response = await fetch("/api/onboarding/quick-scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ website: check.normalized }),
      });
      const payload = (await response.json()) as {
        error?: string;
        claimToken?: string;
        normalizedDomain?: string;
        business?: {
          name?: string | null;
          category?: string | null;
          description?: string | null;
          logoUrl?: string | null;
          colours?: string[];
        };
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
        setPreview({
          claimToken: payload.claimToken,
          normalizedDomain:
            payload.normalizedDomain ||
            new URL(check.normalized).hostname.replace(/^www\./, ""),
          business: {
            name: payload.business?.name ?? null,
            category: payload.business?.category ?? null,
            description: payload.business?.description ?? null,
            logoUrl: payload.business?.logoUrl ?? null,
            colours: Array.isArray(payload.business?.colours)
              ? payload.business.colours.slice(0, 4)
              : [],
          },
        });
        return;
      }

      trackMarketingEvent(marketingEvents.websiteSubmitError, {
        source,
        variant,
        status: response.status,
      });

      if (response.status === 404) {
        // Feature flag disabled on this environment — continue to signup with validated URL.
        router.push(`/signup?website=${encodeURIComponent(check.normalized)}`);
        return;
      }

      setError(
        payload.error ||
          "We could not scan that website right now. Check the address and try again.",
      );
    } catch {
      trackMarketingEvent(marketingEvents.websiteSubmitError, {
        source,
        variant,
      });
      setError(
        "We could not reach that website right now. Please check the URL and try again.",
      );
    } finally {
      setLoading(false);
    }
  }

  const isCta = variant === "cta";
  const isCompact = variant === "compact";
  const isHero = variant === "hero";

  const shellClass =
    isHero || isCta
      ? "pub-input-shell"
      : "flex w-full max-w-xl flex-col gap-3 sm:flex-row sm:items-center";

  const previewPosts = preview ? buildPreviewPosts(preview) : [];
  const accentColour = preview?.business.colours[0] || "#F36A4A";

  return (
    <div
      className={`${isHero ? "pub-hero-form text-center" : ""} ${className}`.trim()}
    >
      <form onSubmit={onSubmit} noValidate className={shellClass}>
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">Website</span>
          <Globe aria-hidden="true" size={16} className="pub-input-icon" />
          <input
            className="pub-input pub-input-with-icon"
            type="text"
            inputMode="url"
            autoComplete="url"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            name="website"
            placeholder={placeholder}
            value={website}
            onChange={(event) => {
              setWebsite(event.target.value);
              if (error) setError(null);
            }}
            disabled={loading}
            aria-invalid={Boolean(error)}
            required
          />
        </label>
        <button
          type="submit"
          className="pub-btn-primary w-full shrink-0 whitespace-nowrap sm:w-auto"
          disabled={loading}
        >
          {loading ? (
            <>
              <LoaderCircle size={17} className="animate-spin" /> Scanning…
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
        <p
          className={`mt-2.5 text-sm font-medium text-[#b91c1c] ${isHero ? "text-center" : ""}`}
          role="alert"
        >
          {error}
        </p>
      )}
      {preview && (
        <div
          className="mt-5 rounded-3xl border border-[rgba(106,75,88,0.16)] bg-[rgba(255,252,248,0.98)] p-5 text-left shadow-[0_24px_60px_rgba(89,55,70,0.14)] sm:p-6"
          aria-live="polite"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[rgba(106,75,88,0.1)] pb-4">
            <div className="flex min-w-0 items-center gap-3">
              {preview.business.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={preview.business.logoUrl}
                  alt=""
                  className="size-10 shrink-0 rounded-xl border border-[rgba(106,75,88,0.12)] bg-white object-contain p-1"
                />
              ) : (
                <span
                  className="grid size-10 shrink-0 place-items-center rounded-xl text-white"
                  style={{ backgroundColor: accentColour }}
                  aria-hidden="true"
                >
                  <Sparkles size={18} />
                </span>
              )}
              <div className="min-w-0">
                <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-[#2f7046]">
                  <CheckCircle2 size={13} aria-hidden="true" /> Instant brand
                  preview ready
                </p>
                <p className="truncate text-base font-semibold text-[#392A34]">
                  {preview.business.name || preview.normalizedDomain}
                  {preview.business.category ? (
                    <span className="ml-2 rounded-full bg-[#fff1e8] px-2.5 py-0.5 text-xs font-medium text-[#c2410c]">
                      {preview.business.category}
                    </span>
                  ) : null}
                </p>
              </div>
            </div>
            {preview.business.colours.length > 0 && (
              <div
                className="flex items-center gap-1.5"
                aria-label="Detected brand colours"
              >
                {preview.business.colours.map((hex) => (
                  <span
                    key={hex}
                    className="size-5 rounded-full border border-black/10"
                    style={{ backgroundColor: hex }}
                    title={hex}
                  />
                ))}
              </div>
            )}
          </div>

          {preview.business.description && (
            <p className="mt-3 text-sm leading-6 text-[#5f4d57]">
              {preview.business.description}
            </p>
          )}

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {previewPosts.map((post, index) => (
              <div
                key={post.platform}
                className="rounded-2xl border border-[rgba(106,75,88,0.12)] bg-white p-3.5"
              >
                <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#8d7983]">
                  Preview {index + 1} · {post.platform}
                </p>
                <p className="mt-1.5 text-sm font-semibold text-[#392A34]">
                  {post.headline}
                </p>
                <p className="mt-1 text-xs leading-5 text-[#6f5d67]">
                  {post.caption}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <Link
              href={`/signup?onboardingClaim=${encodeURIComponent(preview.claimToken)}`}
              className="pub-btn-primary w-full sm:w-auto"
            >
              Generate full visual posts free
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
            <button
              type="button"
              onClick={() => {
                setPreview(null);
                setWebsite("");
              }}
              className="inline-flex min-h-10 items-center gap-1.5 text-xs font-semibold text-[#74606A] hover:text-[#392A34]"
            >
              <RotateCcw size={13} aria-hidden="true" /> Try another website
            </button>
          </div>
          <p className="mt-2 text-[11px] text-[#74606A]">
            No credit card needed to create your free account and render your 2
            full visual preview posts.
          </p>
        </div>
      )}
      {!isCompact && !preview && (
        <p
          className={`mt-3 text-xs text-[#74606A] ${isHero ? "text-center" : ""}`}
        >
          Instant brand preview right here — no card required. Create a free
          account to generate your 2 full visual posts.
        </p>
      )}
    </div>
  );
}
