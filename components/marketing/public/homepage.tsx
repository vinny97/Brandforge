"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Pause, Play, Volume2, VolumeX } from "lucide-react";
import { SiInstagram, SiTiktok, SiX, SiYoutube } from "react-icons/si";
import { homepageContent } from "@/lib/marketing/content/homepage";
import {
  CalendarShowcase,
  type CalendarPost,
} from "@/components/marketing/calendar-showcase";
import { PricingPlans } from "@/components/marketing/pricing-plans";
import { CtaSection } from "./cta-section";
import { FadeInSection } from "./fade-in-section";
import { HeroWebsiteInput } from "./hero-website-input";
import { PlatformIconRow } from "./platform-icon-row";
import { PublicShell } from "./public-shell";
import { SectionHeading } from "./section-heading";
import { StaticImage } from "./static-image";
import { marketingEvents } from "@/lib/marketing/analytics";

const pulseboardLaunchWeek = [
  {
    day: "Mon",
    date: "12",
    image: "/staging/calendar/pulseboard/day-1-teaser.webp",
    platform: "Instagram",
    Icon: SiInstagram,
    time: "9:30 AM",
    status: "Published",
    caption:
      "Pulseboard launch teaser: one home for product, growth and support signals.",
  },
  {
    day: "Tue",
    date: "13",
    image: "/staging/calendar/pulseboard/day-2-problem.webp",
    platform: "TikTok",
    Icon: SiTiktok,
    time: "12:15 PM",
    status: "Published",
    caption:
      "Spreadsheets say what happened. Pulseboard shows where customers get stuck next.",
  },
  {
    day: "Wed",
    date: "14",
    image: "/staging/calendar/pulseboard/day-3-feature.webp",
    platform: "X",
    Icon: SiX,
    time: "10:00 AM",
    status: "Scheduled",
    caption:
      "Shipped: live growth view for cohorts, retention and momentum in one dashboard.",
  },
  {
    day: "Thu",
    date: "15",
    image: "/staging/calendar/pulseboard/day-4-team.webp",
    platform: "YouTube",
    Icon: SiYoutube,
    time: "4:45 PM",
    status: "Ready to approve",
    caption:
      "Shorts plan: how three teammates share one customer story without five tools.",
  },
  {
    day: "Fri",
    date: "16",
    image: "/staging/calendar/pulseboard/day-5-launch.webp",
    platform: "Instagram",
    Icon: SiInstagram,
    time: "9:00 AM",
    status: "Launch day",
    caption:
      "Pulseboard is live. One place for what users love, miss and need next.",
  },
  {
    day: "Sat",
    date: "17",
    image: "/staging/calendar/pulseboard/day-6-founder.webp",
    platform: "TikTok",
    Icon: SiTiktok,
    time: "11:30 AM",
    status: "Ready to approve",
    caption:
      "Built after one founder got tired of stitching five dashboards before every decision.",
  },
  {
    day: "Sun",
    date: "18",
    image: "/staging/calendar/pulseboard/day-7-results.webp",
    platform: "X",
    Icon: SiX,
    time: "6:30 PM",
    status: "Next up",
    caption:
      "Week one: faster questions, clearer priorities, same product truth for the whole team.",
  },
] as const satisfies readonly CalendarPost[];

export function PublicHomepage() {
  const { hero, video, steps, audiences, faqs, finalCta } = homepageContent;

  const [audienceTab, setAudienceTab] =
    useState<(typeof audiences.items)[number]["id"]>("founders");
  const [videoPlaying, setVideoPlaying] = useState(false);
  const [videoMuted, setVideoMuted] = useState(true);
  const videoRef = useRef<HTMLVideoElement>(null);
  const activeAudience =
    audiences.items.find((item) => item.id === audienceTab) ??
    audiences.items[0];

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (reduced) {
      el.pause();
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        if (entry.isIntersecting) {
          void el.play().catch(() => {
            setVideoPlaying(false);
          });
        } else {
          el.pause();
        }
      },
      { rootMargin: "120px 0px", threshold: 0.2 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  function toggleVideo() {
    if (!videoRef.current) return;
    if (videoRef.current.paused) {
      void videoRef.current.play().catch(() => {
        setVideoPlaying(false);
      });
    } else {
      videoRef.current.pause();
    }
  }

  function toggleVideoSound() {
    if (!videoRef.current) return;
    const muted = !videoRef.current.muted;
    videoRef.current.muted = muted;
    setVideoMuted(muted);
  }

  return (
    <PublicShell
      transparentNav
      preloadImage="/marketing/brandforge-hero-world.webp"
    >
      {/* 1. Hero — calm space, one Instrument Serif display headline, immediate preview input */}
      <section className="pub-hero pub-hero-under-nav pb-12 pt-[4.8rem] sm:pb-16 sm:pt-28">
        <div className="pub-hero-scene" aria-hidden="true">
          <div className="pub-hero-scene-image">
            <StaticImage
              src="/marketing/brandforge-hero-world.webp"
              alt=""
              fill
              priority
              sizes="(max-width: 768px) 100vw, 1600px"
              className="object-cover opacity-55"
            />
          </div>
          <div className="pub-hero-scene-fade" />
        </div>

        <div className="pub-shell relative z-10 flex flex-col justify-center sm:min-h-[min(62vh,580px)]">
          <div className="pub-hero-animate mx-auto w-full max-w-2xl text-center">
            <p className="text-[13px] font-medium text-[#52525B]">
              Built for independent businesses · Starter locked at{" "}
              <span className="font-semibold text-[#18181B] tabular-nums">
                £11.99/mo
              </span>{" "}
              for early customers
            </p>
            <h1 className="pub-serif mt-3.5 text-[clamp(2.4rem,6.2vw,4.25rem)] leading-[1.03] text-[#18181B]">
              {hero.titleLead}{" "}
              <span className="text-[#EA5837]">{hero.titleAccent}</span>
            </h1>
            <p className="mx-auto mt-4 max-w-xl text-[15px] leading-6 text-[#52525B] sm:text-[17px] sm:leading-7">
              {hero.body}
            </p>
            <div className="mt-7">
              <HeroWebsiteInput
                ctaLabel={hero.ctaLabel}
                placeholder={hero.inputPlaceholder}
                source="homepage_hero"
                eventName={marketingEvents.heroCtaClick}
              />
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm">
              <a
                href="#video"
                className="inline-flex min-h-10 items-center gap-1.5 font-medium text-[#52525B] transition hover:text-[#18181B]"
              >
                <Play size={13} fill="currentColor" aria-hidden="true" />
                {hero.secondaryCta}
              </a>
              <span className="text-[#D4D4D8]" aria-hidden="true">
                ·
              </span>
              <Link
                href="/signup?plan=STARTER&billing=monthly"
                className="inline-flex min-h-10 items-center gap-1 font-medium text-[#18181B] underline decoration-[#EA5837]/60 underline-offset-4 transition hover:decoration-[#EA5837]"
              >
                Claim Starter at £11.99/mo
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>
            <PlatformIconRow
              label={hero.worksWithLabel}
              className="mt-6 justify-center"
            />
          </div>
        </div>
      </section>

      {/* 2. Product showcase — real 7-day calendar + concise video walkthrough */}
      <section id="examples" className="pub-band pub-band-soft">
        <div className="pub-shell">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <SectionHeading
              align="left"
              badge="Your week in one view"
              title="One calendar for every channel, ready to approve"
              subtitle="Review captions, creative and posting times side by side before anything goes live."
            />
            <Link
              href="/how-it-works"
              className="inline-flex shrink-0 items-center gap-1.5 text-sm font-medium text-[#18181B] underline decoration-[#18181B]/25 underline-offset-4 transition hover:decoration-[#EA5837]"
            >
              See full workflow
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </div>
          <div className="mt-8">
            <CalendarShowcase posts={pulseboardLaunchWeek} />
          </div>

          <div
            id="video"
            className="mt-10 grid items-center gap-6 rounded-2xl border border-[rgba(24,24,27,0.09)] bg-white p-5 sm:mt-12 sm:p-8 lg:grid-cols-[0.9fr_1.1fr] lg:gap-10"
          >
            <div>
              <span className="pub-badge">{video.badge}</span>
              <h3 className="mt-2 text-xl font-semibold tracking-[-0.02em] text-[#18181B] sm:text-2xl">
                {video.title}
              </h3>
              <p className="mt-3 text-sm leading-6 text-[#52525B] sm:text-[15px]">
                {video.body}
              </p>
              <ul className="mt-5 space-y-2.5 border-t border-[rgba(24,24,27,0.08)] pt-4">
                {video.bullets.map((bullet) => (
                  <li
                    key={bullet}
                    className="flex items-start gap-2.5 text-sm text-[#18181B]"
                  >
                    <span
                      className="mt-2 size-1.5 shrink-0 rounded-full bg-[#EA5837]"
                      aria-hidden="true"
                    />
                    <span>{bullet}</span>
                  </li>
                ))}
              </ul>
              <Link
                href="/signup?plan=STARTER&billing=monthly"
                className="pub-btn-primary mt-6 w-full sm:w-fit"
              >
                Put my content on autopilot
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
            <div className="rounded-xl border border-[rgba(24,24,27,0.09)] bg-[#F3F1EC] p-4 sm:p-6">
              <div className="relative mx-auto max-w-[320px] overflow-hidden rounded-xl border border-[rgba(24,24,27,0.09)] bg-[#18181B] shadow-[0_16px_36px_rgba(24,24,27,0.14)]">
                <video
                  ref={videoRef}
                  className="aspect-[9/16] w-full object-cover"
                  aria-label="BrandForge creating and preparing social content"
                  muted={videoMuted}
                  loop
                  playsInline
                  preload="metadata"
                  poster="/videos/brandforge-reel-poster.jpg"
                  onPlay={() => setVideoPlaying(true)}
                  onPause={() => setVideoPlaying(false)}
                >
                  <source src={video.src} type="video/mp4" />
                </video>
                <div className="absolute bottom-3 right-3 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={toggleVideoSound}
                    aria-label={videoMuted ? "Turn sound on" : "Turn sound off"}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#18181B]/85 px-3 text-xs font-medium text-white transition hover:bg-[#18181B]"
                  >
                    {videoMuted ? <VolumeX size={13} /> : <Volume2 size={13} />}
                    {videoMuted ? "Sound on" : "Sound off"}
                  </button>
                  <button
                    type="button"
                    onClick={toggleVideo}
                    aria-label={
                      videoPlaying ? "Pause product video" : "Play product video"
                    }
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#18181B]/85 px-3 text-xs font-medium text-white transition hover:bg-[#18181B]"
                  >
                    {videoPlaying ? <Pause size={13} /> : <Play size={13} />}
                    {videoPlaying ? "Pause" : "Play"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. How it works — compact 3-step horizontal strip */}
      <section id="how-it-works" className="pub-band pub-band-cream">
        <div className="pub-shell">
          <SectionHeading
            align="left"
            badge="How it works"
            title="From website URL to scheduled week in three steps"
          />
          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {steps.items.slice(0, 3).map((step) => (
              <div
                key={step.number}
                className="rounded-2xl border border-[rgba(24,24,27,0.09)] bg-white p-6"
              >
                <span className="text-xs font-semibold tabular-nums text-[#EA5837]">
                  {step.number}
                </span>
                <h3 className="mt-3 text-base font-semibold tracking-[-0.015em] text-[#18181B]">
                  {step.title}
                </h3>
                <p className="mt-2 text-sm leading-6 text-[#52525B]">
                  {step.body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4. Built for your business — tabbed real-photography showcase */}
      <section id="built-for" className="pub-band pub-band-soft">
        <div className="pub-shell">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <SectionHeading
              align="left"
              badge="Built for real businesses"
              title="Tailored to what you actually sell"
              subtitle="BrandForge adapts tone, visual style and post structure to your business — not generic templates."
            />
            <div className="flex flex-wrap gap-1.5" role="tablist">
              {audiences.items.map((item) => {
                const active = item.id === audienceTab;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setAudienceTab(item.id)}
                    className={`rounded-lg px-3.5 py-2 text-xs font-medium transition ${
                      active
                        ? "bg-[#18181B] text-white"
                        : "border border-[rgba(24,24,27,0.09)] bg-white text-[#52525B] hover:text-[#18181B]"
                    }`}
                  >
                    {item.tab}
                  </button>
                );
              })}
            </div>
          </div>

          <FadeInSection className="mt-7 overflow-hidden rounded-2xl border border-[rgba(24,24,27,0.09)] bg-white">
            <div className="grid lg:grid-cols-[1.05fr_0.95fr]">
              <div className="flex flex-col justify-between p-6 sm:p-8 lg:p-10">
                <div>
                  <span className="pub-badge">{activeAudience.eyebrow}</span>
                  <h3 className="mt-2.5 text-xl font-semibold tracking-[-0.02em] text-[#18181B] sm:text-2xl">
                    {activeAudience.title}
                  </h3>
                  <p className="mt-3 text-sm leading-6 text-[#52525B] sm:text-[15px]">
                    {activeAudience.body}
                  </p>
                  <ul className="mt-5 space-y-2.5">
                    {activeAudience.bullets.map((bullet) => (
                      <li
                        key={bullet}
                        className="flex items-start gap-2.5 text-sm text-[#18181B]"
                      >
                        <span
                          className="mt-2 size-1.5 shrink-0 rounded-full bg-[#EA5837]"
                          aria-hidden="true"
                        />
                        <span>{bullet}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-7 flex flex-wrap items-center justify-between gap-4 border-t border-[rgba(24,24,27,0.08)] pt-5">
                  <div className="flex gap-6">
                    {activeAudience.metrics.map(([value, label]) => (
                      <div key={label}>
                        <p className="text-base font-semibold tabular-nums text-[#18181B]">
                          {value}
                        </p>
                        <p className="text-xs text-[#71717A]">{label}</p>
                      </div>
                    ))}
                  </div>
                  <Link
                    href="/signup?plan=STARTER&billing=monthly"
                    className="pub-btn-primary"
                  >
                    Make my first week
                    <ArrowRight size={15} aria-hidden="true" />
                  </Link>
                </div>
              </div>

              <div className="relative min-h-[260px] bg-[#F3F1EC] lg:min-h-full">
                <StaticImage
                  src={activeAudience.image}
                  alt={activeAudience.imageAlt}
                  fill
                  className="object-cover"
                  sizes="(max-width: 1024px) 100vw, 50vw"
                />
              </div>
            </div>
          </FadeInSection>

          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#71717A]">
            <span>Explore by business type:</span>
            <Link
              href="/small-business-marketing"
              className="font-medium text-[#18181B] underline decoration-[#18181B]/25 underline-offset-4 hover:decoration-[#EA5837]"
            >
              Small businesses
            </Link>
            <Link
              href="/saas-marketing"
              className="font-medium text-[#18181B] underline decoration-[#18181B]/25 underline-offset-4 hover:decoration-[#EA5837]"
            >
              SaaS &amp; founders
            </Link>
          </div>
        </div>
      </section>

      {/* 5. Pricing */}
      <section id="pricing" className="pub-band pub-band-cream">
        <div className="pub-shell">
          <SectionHeading
            badge="Pricing"
            title="Simple plans. Keep consistency moving"
            subtitle="No agency retainer and no seat maths. Early customers lock in Starter at £11.99/mo for life."
          />
          <div className="mt-8 flex flex-col items-center">
            <PricingPlans />
          </div>
          <p className="mx-auto mt-6 max-w-xl text-center text-sm text-[#52525B]">
            Preview your brand free first, then subscribe to Starter or Growth
            to unlock your calendar and publishing.{" "}
            <Link
              href="/pricing"
              className="font-medium text-[#EA5837] underline underline-offset-4"
            >
              Compare every plan
            </Link>
          </p>
        </div>
      </section>

      {/* 6. FAQ + Closing CTA */}
      <section id="faq" className="pub-band pub-band-soft">
        <div className="pub-shell">
          <div className="grid gap-8 lg:grid-cols-[0.75fr_1.25fr] lg:gap-12">
            <div>
              <SectionHeading
                align="left"
                badge="Questions"
                title="Straight answers before you start"
                subtitle="Everything you need to know about previews, approvals, and cancelling."
              />
            </div>
            <div className="divide-y divide-[rgba(24,24,27,0.09)] rounded-2xl border border-[rgba(24,24,27,0.09)] bg-white">
              {faqs.map((faq) => (
                <details key={faq.question} className="group px-5 py-4 sm:px-6">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[15px] font-medium text-[#18181B]">
                    <span>{faq.question}</span>
                    <span
                      className="text-lg font-normal text-[#71717A] transition group-open:rotate-45"
                      aria-hidden="true"
                    >
                      +
                    </span>
                  </summary>
                  <p className="mt-2.5 pr-6 text-sm leading-6 text-[#52525B]">
                    {faq.answer}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </div>
      </section>

      <CtaSection
        title={finalCta.title}
        body={finalCta.body}
        trust={finalCta.trust}
        ctaLabel={finalCta.ctaLabel}
        source="homepage_final"
      />
    </PublicShell>
  );
}
