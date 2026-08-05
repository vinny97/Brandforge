"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Pause,
  Play,
  X as Close,
} from "lucide-react";
import { SiInstagram, SiTiktok, SiX, SiYoutube } from "react-icons/si";
import { homepageContent } from "@/lib/marketing/content/homepage";
import {
  CalendarShowcase,
  type CalendarPost,
} from "@/components/marketing/calendar-showcase";
import { ComparisonShowcase } from "@/components/marketing/comparison-showcase";
import { PricingPlans } from "@/components/marketing/pricing-plans";
import { CtaSection } from "./cta-section";
import { FadeInSection } from "./fade-in-section";
import { HeroWebsiteInput } from "./hero-website-input";
import { PlatformIconRow } from "./platform-icon-row";
import { PlatformPageCard } from "./platform-page-card";
import { PublicShell } from "./public-shell";
import { ScrollingContentRail } from "./scrolling-content-rail";
import { SectionHeading } from "./section-heading";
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
      "Something calmer is coming. Pulseboard turns scattered product signals into one clear view.",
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
      "Spreadsheets tell you what happened. Pulseboard shows where customers get stuck and what to fix next.",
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
      "Meet the live growth view: cohorts, retention and momentum in one dashboard built for small SaaS teams.",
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
      "Three people, one shared view. Give product, growth and support the same customer story.",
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
      "Pulseboard is live. One home for the signals that tell you what users love, miss and need next.",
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
      "Built by a founder tired of stitching together five dashboards before every product decision.",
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
      "One week in: faster questions, clearer priorities and a product team moving from the same truth.",
  },
] as const satisfies readonly CalendarPost[];

export function PublicHomepage() {
  const content = homepageContent;
  const { hero, video, steps, benefits, audiences, comparison, fit, story, faqs, testimonials, platforms, calendar, finalCta, contentRail } =
    content;

  const [audienceIndex, setAudienceIndex] = useState(0);
  const [audienceTab, setAudienceTab] = useState<(typeof audiences.items)[number]["id"]>("founders");
  const [videoPlaying, setVideoPlaying] = useState(true);
  const videoRef = useRef<HTMLVideoElement>(null);
  const activeAudience =
    audiences.items.find((item) => item.id === audienceTab) ?? audiences.items[0];

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;
    const timer = window.setInterval(() => {
      setAudienceIndex((current) => (current + 1) % hero.rotatingAudiences.length);
    }, 2400);
    return () => window.clearInterval(timer);
  }, [hero.rotatingAudiences.length]);

  function toggleVideo() {
    if (!videoRef.current) return;
    if (videoRef.current.paused) {
      void videoRef.current.play();
      setVideoPlaying(true);
    } else {
      videoRef.current.pause();
      setVideoPlaying(false);
    }
  }

  return (
    <PublicShell transparentNav>
      {/* Hero — scene is full-bleed under the transparent nav */}
      <section className="pub-hero pub-hero-under-nav min-h-[min(92vh,880px)] pb-12 pt-[5.5rem] sm:pb-16 sm:pt-28">
        <div className="pub-hero-scene" aria-hidden="true">
          <div className="pub-hero-scene-image">
            <Image
              src="/marketing/hero-sunset.webp"
              alt=""
              fill
              priority
              sizes="100vw"
              className="object-cover"
            />
          </div>
          <div className="pub-hero-scene-glow" />
          <div className="pub-hero-scene-fade" />
        </div>

        <div className="pub-shell relative z-10 flex min-h-[min(72vh,680px)] flex-col justify-center">
          <div className="pub-hero-animate mx-auto w-full max-w-3xl text-center">
            <span className="pub-badge">✦ {hero.badge}</span>
            <p className="mt-5 text-sm font-semibold tracking-wide text-[#6f625a]">
              {hero.outcome}{" "}
              <span className="text-[#2a211c]">
                Built for{" "}
                <strong
                  key={hero.rotatingAudiences[audienceIndex]}
                  className="text-[#e85d3b]"
                  aria-live="polite"
                >
                  {hero.rotatingAudiences[audienceIndex]}
                </strong>
              </span>
            </p>
            <h1 className="pub-serif mt-3 text-[clamp(2.6rem,6.2vw,4.6rem)] text-[#2a211c]">
              {hero.titleLead}{" "}
              <span className="italic text-[#e85d3b]">{hero.titleAccent}</span>
            </h1>
            <p className="mx-auto mt-5 max-w-xl text-base leading-7 text-[#6f625a] sm:text-lg sm:leading-8">
              {hero.body}
            </p>
            <div className="mt-8">
              <HeroWebsiteInput
                ctaLabel={hero.ctaLabel}
                placeholder={hero.inputPlaceholder}
                source="homepage_hero"
                eventName={marketingEvents.heroCtaClick}
              />
            </div>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <a href="#video" className="pub-btn-ghost gap-2">
                <Play size={15} fill="currentColor" aria-hidden="true" />
                {hero.secondaryCta}
              </a>
              <Link href="/signup" className="text-sm font-semibold text-[#5c524b] underline-offset-4 hover:underline">
                Or start 3-day trial
              </Link>
            </div>
            <PlatformIconRow
              label={hero.worksWithLabel}
              className="mt-7 justify-center"
            />
            <div className="mt-5 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs font-medium text-[#8a7f76]">
              <span className="inline-flex items-center gap-1.5">
                <Check size={14} className="text-[#e85d3b]" /> 3-day trial
              </span>
              <span>Approve before publishing</span>
              <span>Cancel anytime</span>
            </div>
          </div>
        </div>
      </section>

      <ScrollingContentRail items={[...contentRail]} />

      {/* Video */}
      <section id="video" className="py-16 sm:py-20">
        <div className="pub-shell grid items-center gap-10 lg:grid-cols-2">
          <FadeInSection>
            <span className="pub-badge">{video.badge}</span>
            <h2 className="pub-section-title mt-4">{video.title}</h2>
            <p className="pub-section-sub mt-3 !mx-0">{video.body}</p>
            <ul className="mt-6 space-y-3">
              {video.bullets.map((bullet) => (
                <li
                  key={bullet}
                  className="flex items-start gap-2.5 text-sm font-medium leading-6 text-[#4f463f]"
                >
                  <CheckCircle2
                    size={18}
                    className="mt-0.5 shrink-0 text-[#e85d3b]"
                    aria-hidden="true"
                  />
                  {bullet}
                </li>
              ))}
            </ul>
            <Link href="/signup" className="pub-btn-primary mt-8 w-fit">
              Put my content on autopilot
              <ArrowRight size={17} aria-hidden="true" />
            </Link>
          </FadeInSection>
          <FadeInSection className="relative overflow-hidden rounded-[1.75rem] border border-[rgba(70,52,40,0.1)] bg-[#1a1614] shadow-[0_30px_80px_rgba(90,50,30,0.16)]">
            <video
              ref={videoRef}
              className="aspect-[16/10] w-full object-cover"
              aria-label="BrandForge creating and preparing social content"
              autoPlay
              loop
              muted
              playsInline
              preload="metadata"
            >
              <source src={video.src} type="video/mp4" />
            </video>
            <button
              type="button"
              onClick={toggleVideo}
              className="absolute bottom-4 right-4 grid size-12 place-items-center rounded-full bg-white/95 text-[#2a211c] shadow-lg transition hover:scale-105"
              aria-label={videoPlaying ? "Pause product video" : "Play product video"}
            >
              {videoPlaying ? (
                <Pause size={18} />
              ) : (
                <Play size={18} fill="currentColor" className="ml-0.5" />
              )}
            </button>
          </FadeInSection>
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="py-16 sm:py-20">
        <div className="pub-shell">
          <FadeInSection>
            <SectionHeading
              badge={steps.badge}
              title={
                <>
                  From website to a full <em className="accent">week</em>
                </>
              }
              subtitle={steps.subtitle}
            />
          </FadeInSection>
          <div className="pub-stagger mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {steps.items.map((step) => (
              <FadeInSection key={step.number} className="pub-card h-full p-5 sm:p-6">
                <span className="grid size-10 place-items-center rounded-2xl bg-[rgba(232,93,59,0.1)] text-sm font-bold text-[#e85d3b]">
                  {step.number}
                </span>
                <h3 className="mt-4 text-lg font-semibold tracking-[-0.02em] text-[#2a211c]">
                  {step.title}
                </h3>
                <p className="mt-2 text-sm leading-6 text-[#6f625a]">{step.body}</p>
              </FadeInSection>
            ))}
          </div>
          <div className="mt-8 text-center">
            <Link href="/how-it-works" className="text-sm font-semibold text-[#e85d3b]">
              See the full journey →
            </Link>
          </div>
        </div>
      </section>

      {/* Benefits */}
      <section className="py-16 sm:py-20">
        <div className="pub-shell">
          <FadeInSection>
            <SectionHeading badge={benefits.badge} title={benefits.title} />
          </FadeInSection>
          <div className="pub-stagger mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {benefits.items.map((item) => (
              <FadeInSection key={item.number} className="pub-card p-5 sm:p-6">
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#e85d3b]">
                  {item.number}
                </p>
                <h3 className="mt-3 text-lg font-semibold text-[#2a211c]">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-6 text-[#6f625a]">{item.body}</p>
              </FadeInSection>
            ))}
          </div>
        </div>
      </section>

      {/* Calendar */}
      <section className="py-16 sm:py-20">
        <div className="pub-shell">
          <FadeInSection>
            <SectionHeading
              badge={calendar.badge}
              title={calendar.title}
              subtitle={calendar.subtitle}
              align="left"
            />
          </FadeInSection>
          <div className="mt-8">
            <CalendarShowcase
              posts={pulseboardLaunchWeek}
              initialIndex={4}
              calendarLabel="PULSEBOARD LAUNCH"
              rangeLabel="12–18 August"
              readyLabel="Campaign ready"
            />
          </div>
        </div>
      </section>

      {/* Industries / audiences */}
      <section id="built-for" className="py-16 sm:py-20">
        <div className="pub-shell">
          <FadeInSection>
            <SectionHeading
              badge={audiences.badge}
              title={audiences.title}
              subtitle={audiences.subtitle}
            />
          </FadeInSection>
          <div
            className="mt-8 flex flex-wrap justify-center gap-2"
            role="tablist"
            aria-label="Choose your business type"
          >
            {audiences.items.map((audience) => (
              <button
                key={audience.id}
                type="button"
                role="tab"
                aria-selected={activeAudience.id === audience.id}
                onClick={() => setAudienceTab(audience.id)}
                className={`rounded-full px-4 py-2.5 text-sm font-semibold transition ${
                  activeAudience.id === audience.id
                    ? "bg-[#2a211c] text-white shadow-md"
                    : "border border-[rgba(70,52,40,0.12)] bg-white/80 text-[#5c524b] hover:bg-white"
                }`}
              >
                {audience.tab}
              </button>
            ))}
          </div>
          <div
            className="pub-card mt-8 grid overflow-hidden lg:grid-cols-2"
            role="tabpanel"
            key={activeAudience.id}
          >
            <div className="flex flex-col p-6 sm:p-8">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#e85d3b]">
                {activeAudience.eyebrow}
              </p>
              <h3 className="mt-3 text-2xl font-semibold tracking-[-0.03em] text-[#2a211c] sm:text-3xl">
                {activeAudience.title}
              </h3>
              <p className="mt-3 text-sm leading-7 text-[#6f625a] sm:text-base">
                {activeAudience.body}
              </p>
              <ul className="mt-5 space-y-2.5">
                {activeAudience.bullets.map((bullet) => (
                  <li
                    key={bullet}
                    className="flex items-start gap-2 text-sm font-medium leading-6 text-[#4f463f]"
                  >
                    <Check
                      size={16}
                      className="mt-0.5 shrink-0 text-[#e85d3b]"
                      aria-hidden="true"
                    />
                    {bullet}
                  </li>
                ))}
              </ul>
              <Link href="/signup" className="pub-btn-primary mt-7 w-fit">
                Make my first week
                <ArrowRight size={17} aria-hidden="true" />
              </Link>
            </div>
            <div className="relative min-h-[280px] bg-[#f0e7dc] lg:min-h-full">
              <Image
                src={activeAudience.image}
                alt={activeAudience.imageAlt}
                fill
                className="object-cover"
                sizes="(max-width: 1024px) 100vw, 50vw"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/55 to-transparent p-5 pt-16">
                <div className="grid grid-cols-3 gap-3">
                  {activeAudience.metrics.map(([value, label]) => (
                    <div
                      key={label}
                      className="rounded-xl border border-white/20 bg-white/15 px-2 py-2 text-center backdrop-blur"
                    >
                      <strong className="block text-sm font-bold text-white sm:text-base">
                        {value}
                      </strong>
                      <span className="text-[10px] font-medium text-white/80">
                        {label}
                      </span>
                    </div>
                  ))}
                </div>
                <p className="mt-2 text-center text-[10px] text-white/70">
                  Illustrative examples. Results vary.
                </p>
              </div>
            </div>
          </div>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link href="/saas-marketing" className="pub-btn-ghost text-sm">
              SaaS marketing →
            </Link>
            <Link href="/small-business-marketing" className="pub-btn-ghost text-sm">
              Small business marketing →
            </Link>
          </div>
        </div>
      </section>

      {/* Comparison by industry */}
      <section id="examples" className="py-16 sm:py-20">
        <div className="pub-shell">
          <FadeInSection>
            <SectionHeading
              badge={comparison.badge}
              title={comparison.title}
              subtitle={comparison.subtitle}
              align="left"
            />
          </FadeInSection>
          <div className="mt-8">
            <ComparisonShowcase />
          </div>
        </div>
      </section>

      {/* Platform pages */}
      <section className="py-16 sm:py-20">
        <div className="pub-shell">
          <FadeInSection>
            <SectionHeading
              badge={platforms.badge}
              title={platforms.title}
              subtitle={platforms.subtitle}
            />
          </FadeInSection>
          <div className="pub-stagger mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {platforms.items.map((platform) => (
              <PlatformPageCard key={platform.id} {...platform} />
            ))}
          </div>
        </div>
      </section>

      {/* Fit check */}
      <section className="py-16 sm:py-20">
        <div className="pub-shell">
          <FadeInSection>
            <SectionHeading
              badge={fit.badge}
              title={fit.title}
              subtitle={fit.subtitle}
            />
          </FadeInSection>
          <div className="mt-10 grid gap-5 lg:grid-cols-2">
            <FadeInSection className="pub-card border-[rgba(180,80,60,0.15)] p-6 sm:p-8">
              <span className="rounded-full bg-[#fde8e4] px-3 py-1 text-xs font-bold uppercase tracking-[0.12em] text-[#c2410c]">
                Probably not
              </span>
              <h3 className="mt-4 text-xl font-semibold text-[#2a211c]">
                This is not for you if…
              </h3>
              <ul className="mt-5 space-y-3">
                {fit.no.map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-2.5 text-sm leading-6 text-[#6f625a]"
                  >
                    <Close
                      size={16}
                      className="mt-0.5 shrink-0 text-[#c2410c]"
                      aria-hidden="true"
                    />
                    {item}
                  </li>
                ))}
              </ul>
            </FadeInSection>
            <FadeInSection className="pub-card border-[rgba(40,140,90,0.18)] p-6 sm:p-8">
              <span className="rounded-full bg-[#e4f7ec] px-3 py-1 text-xs font-bold uppercase tracking-[0.12em] text-[#16734b]">
                Sounds like you
              </span>
              <h3 className="mt-4 text-xl font-semibold text-[#2a211c]">
                This is for you if…
              </h3>
              <ul className="mt-5 space-y-3">
                {fit.yes.map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-2.5 text-sm leading-6 text-[#6f625a]"
                  >
                    <Check
                      size={16}
                      className="mt-0.5 shrink-0 text-[#16734b]"
                      aria-hidden="true"
                    />
                    {item}
                  </li>
                ))}
              </ul>
            </FadeInSection>
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="py-16 sm:py-20">
        <div className="pub-shell">
          <FadeInSection>
            <SectionHeading
              badge="Simple pricing"
              title="Start with a 3-day trial. Keep consistency moving."
              subtitle="No agency retainer and no complicated seat maths. Choose the capacity your business needs."
            />
          </FadeInSection>
          <div className="mt-10 flex flex-col items-center">
            <PricingPlans />
          </div>
          <p className="mx-auto mt-8 max-w-xl text-center text-sm text-[#8a7f76]">
            Choose Starter or Growth, add your card securely, and try BrandForge
            for three days.{" "}
            <Link href="/pricing" className="font-semibold text-[#e85d3b]">
              Compare every plan
            </Link>
          </p>
        </div>
      </section>

      {/* Story */}
      <section id="story" className="py-16 sm:py-20">
        <div className="pub-shell grid items-center gap-10 lg:grid-cols-[0.85fr_1.15fr]">
          <FadeInSection className="pub-card flex flex-col items-center justify-center p-10 text-center">
            <Image
              src="/brand/brandforge-app-icon-1024.png"
              alt=""
              width={96}
              height={96}
              className="rounded-[22px] shadow-[0_16px_40px_rgba(255,92,53,0.25)]"
            />
            <p className="mt-5 text-sm font-semibold text-[#6f625a]">
              Built for the people doing the work.
            </p>
          </FadeInSection>
          <FadeInSection>
            <span className="pub-badge">{story.badge}</span>
            <h2 className="pub-section-title mt-4">{story.title}</h2>
            {story.paragraphs.map((paragraph) => (
              <p key={paragraph.slice(0, 24)} className="mt-4 text-base leading-7 text-[#6f625a]">
                {paragraph}
              </p>
            ))}
            <blockquote className="mt-6 border-l-4 border-[#e85d3b] pl-5 text-lg font-medium leading-8 text-[#2a211c]">
              {story.quote}
            </blockquote>
            <div className="mt-5">
              <strong className="block text-sm text-[#2a211c]">
                The BrandForge team
              </strong>
              <span className="text-xs text-[#8a7f76]">
                Building a calmer way to grow
              </span>
            </div>
          </FadeInSection>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="py-16 sm:py-20">
        <div className="pub-shell grid gap-10 lg:grid-cols-[0.9fr_1.1fr]">
          <FadeInSection>
            <span className="pub-badge">Questions, answered</span>
            <h2 className="pub-section-title mt-4">
              Everything you need before your first week.
            </h2>
            <p className="pub-section-sub !mx-0 mt-3">
              Start small, keep control and only add automation when it earns
              your trust.
            </p>
          </FadeInSection>
          <div className="space-y-3">
            {faqs.map((faq, index) => (
              <FadeInSection key={faq.question}>
                <details
                  className="pub-card group p-5"
                  open={index === 0}
                >
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-left text-base font-semibold text-[#2a211c]">
                    {faq.question}
                    <span className="text-[#e85d3b] transition group-open:rotate-45">
                      +
                    </span>
                  </summary>
                  <p className="mt-3 text-sm leading-7 text-[#6f625a]">
                    {faq.answer}
                  </p>
                </details>
              </FadeInSection>
            ))}
          </div>
        </div>
      </section>

      {/* Testimonials */}
      <section className="py-16 sm:py-20">
        <div className="pub-shell">
          <FadeInSection>
            <SectionHeading
              badge="What people say"
              title="Less second-guessing. More “that is ready.”"
            />
          </FadeInSection>
          <div className="pub-stagger mt-10 grid gap-5 md:grid-cols-3">
            {testimonials.map((item) => (
              <FadeInSection key={item.role} className="pub-card p-6">
                <p className="text-amber-500" aria-label="Five stars">
                  ★★★★★
                </p>
                <blockquote className="mt-3 text-base font-medium leading-7 text-[#2a211c]">
                  “{item.quote}”
                </blockquote>
                <p className="mt-4 text-sm font-semibold text-[#6f625a]">
                  {item.role}
                </p>
              </FadeInSection>
            ))}
          </div>
        </div>
      </section>

      <CtaSection
        title={finalCta.title}
        body={finalCta.body}
        ctaLabel={finalCta.ctaLabel}
        trust={finalCta.trust}
        source="homepage_final"
      />
    </PublicShell>
  );
}
