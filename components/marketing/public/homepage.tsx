"use client";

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
  const content = homepageContent;
  const { hero, video, steps, benefits, audiences, comparison, fit, story, faqs, testimonials, platforms, calendar, finalCta, contentRail } =
    content;

  const [audienceIndex, setAudienceIndex] = useState(0);
  const [audienceTab, setAudienceTab] = useState<(typeof audiences.items)[number]["id"]>("founders");
  const [videoPlaying, setVideoPlaying] = useState(false);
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

  // Start the product video only when it enters the viewport so hero LCP
  // images and the first paint are not competing with a multi-MB download.
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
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

  return (
    <PublicShell preloadImage="/marketing/brandforge-hero-world.webp">
      {/* Hero */}
      <section className="pub-hero pb-10 pt-10 sm:pb-20 sm:pt-16">
        <div className="pub-hero-scene" aria-hidden="true">
          <div className="pub-hero-scene-image">
            <StaticImage
              src="/marketing/brandforge-hero-world.webp"
              alt=""
              fill
              priority
              sizes="(max-width: 768px) 100vw, 1600px"
              className="object-cover"
            />
          </div>
          <div className="pub-hero-scene-fade" />
        </div>

        <div className="pub-shell relative z-10 flex flex-col justify-center sm:min-h-[min(68vh,640px)]">
          <div className="pub-hero-animate mx-auto w-full max-w-3xl text-center">
            <Link
              href="/pricing"
              className="pub-badge transition hover:border-[rgba(243,106,74,0.45)] hover:bg-[#fff1e8]"
            >
              ✦ {hero.badge}
              <ArrowRight size={12} aria-hidden="true" />
            </Link>
            <p className="mt-3.5 text-xs font-semibold tracking-wide text-[#74606A] sm:mt-5 sm:text-sm">
              {hero.outcome}{" "}
              <span className="text-[#392A34]">
                Built for{" "}
                <strong
                  key={hero.rotatingAudiences[audienceIndex]}
                  className="text-[#F36A4A]"
                  aria-live="polite"
                >
                  {hero.rotatingAudiences[audienceIndex]}
                </strong>
              </span>
            </p>
            <h1 className="pub-serif mt-2.5 text-[clamp(2.2rem,9.2vw,4.6rem)] leading-[1.03] text-[#392A34] sm:mt-3">
              {hero.titleLead}{" "}
              <span className="italic text-[#F36A4A]">{hero.titleAccent}</span>
            </h1>
            <p className="mx-auto mt-3.5 max-w-xl text-[15px] leading-6 text-[#74606A] sm:mt-5 sm:text-lg sm:leading-8">
              {hero.body}
            </p>
            <div className="mt-6 sm:mt-8">
              <HeroWebsiteInput
                ctaLabel={hero.ctaLabel}
                placeholder={hero.inputPlaceholder}
                source="homepage_hero"
                eventName={marketingEvents.heroCtaClick}
              />
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-2.5 sm:mt-5 sm:gap-3">
              <a href="#video" className="pub-btn-ghost gap-2">
                <Play size={15} fill="currentColor" aria-hidden="true" />
                {hero.secondaryCta}
              </a>
              <Link
                href="/signup?plan=STARTER&billing=monthly"
                className="inline-flex min-h-11 items-center gap-1 px-2 text-sm font-semibold text-[#74606A] underline-offset-4 hover:text-[#392A34] hover:underline"
              >
                Claim Starter at £11.99/mo
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>
            <PlatformIconRow
              label={hero.worksWithLabel}
              className="mt-5 justify-center sm:mt-7"
            />
            <div className="mt-4 flex flex-wrap items-center justify-center gap-x-3.5 gap-y-1.5 text-xs font-medium text-[#74606A] sm:mt-5 sm:gap-x-4 sm:gap-y-2 sm:text-[#9a8790]">
              <span className="inline-flex items-center gap-1.5">
                <Check size={14} className="text-[#F36A4A]" /> Instant free
                website preview
              </span>
              <span>Starter locked at £11.99/mo for life</span>
              <span>Approve before publishing</span>
            </div>
          </div>
        </div>
      </section>

      <ScrollingContentRail items={[...contentRail]} />

      {/* Video */}
      <section id="video" className="pub-band pub-band-soft">
        <div className="pub-shell grid items-center gap-8 sm:gap-10 lg:grid-cols-2">
          <FadeInSection>
            <span className="pub-badge">{video.badge}</span>
            <h2 className="pub-section-title mt-4">{video.title}</h2>
            <p className="pub-section-sub mt-3 !mx-0">{video.body}</p>
            <ul className="mt-5 space-y-2.5 sm:mt-6 sm:space-y-3">
              {video.bullets.map((bullet) => (
                <li
                  key={bullet}
                  className="flex items-start gap-2.5 text-sm font-medium leading-6 text-[#392A34]"
                >
                  <CheckCircle2
                    size={18}
                    className="mt-0.5 shrink-0 text-[#F36A4A]"
                    aria-hidden="true"
                  />
                  {bullet}
                </li>
              ))}
            </ul>
            <Link
              href="/signup"
              className="pub-btn-primary mt-6 w-full sm:mt-8 sm:w-fit"
            >
              Put my content on autopilot
              <ArrowRight size={17} aria-hidden="true" />
            </Link>
          </FadeInSection>
          <FadeInSection className="pub-card relative overflow-hidden !p-0 shadow-[0_24px_60px_rgba(89,55,70,0.14)]">
            <video
              ref={videoRef}
              className="aspect-video w-full bg-[#f5ebe3] object-cover"
              aria-label="BrandForge creating and preparing social content"
              poster="/marketing/how-it-works-hero.webp"
              loop
              muted
              playsInline
              preload="metadata"
              onPlay={() => setVideoPlaying(true)}
              onPause={() => setVideoPlaying(false)}
            >
              <source src={video.src} type="video/mp4" />
            </video>
            <button
              type="button"
              onClick={toggleVideo}
              className="absolute bottom-4 right-4 grid size-12 place-items-center rounded-full bg-[rgba(255,252,248,0.95)] text-[#392A34] shadow-lg transition hover:scale-105"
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
      <section id="how-it-works" className="pub-band pub-band-warm">
        <div className="pub-shell">
          <FadeInSection>
            <SectionHeading
              badge={steps.badge}
              title={
                <>
                  From website to first <em className="accent">posts</em>
                </>
              }
              subtitle={steps.subtitle}
            />
          </FadeInSection>
          <div className="pub-stagger mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {steps.items.map((step) => (
              <FadeInSection key={step.number} className="pub-card h-full p-5 sm:p-6">
                <span className="grid size-10 place-items-center rounded-2xl bg-[rgba(243,106,74,0.12)] text-sm font-bold text-[#F36A4A]">
                  {step.number}
                </span>
                <h3 className="mt-4 text-lg font-semibold tracking-[-0.02em] text-[#392A34]">
                  {step.title}
                </h3>
                <p className="mt-2 text-sm leading-6 text-[#74606A]">{step.body}</p>
              </FadeInSection>
            ))}
          </div>
          <div className="mt-8 text-center">
            <Link href="/how-it-works" className="text-sm font-semibold text-[#F36A4A]">
              See the full journey →
            </Link>
          </div>
        </div>
      </section>

      {/* Benefits / Creative Intelligence */}
      <section className="pub-band pub-band-lavender">
        <div className="pub-shell">
          <FadeInSection>
            <SectionHeading badge={benefits.badge} title={benefits.title} />
          </FadeInSection>
          <div className="pub-stagger mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {benefits.items.map((item) => (
              <FadeInSection key={item.number} className="pub-card p-5 sm:p-6">
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#F36A4A]">
                  {item.number}
                </p>
                <h3 className="mt-3 text-lg font-semibold text-[#392A34]">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-6 text-[#74606A]">{item.body}</p>
              </FadeInSection>
            ))}
          </div>
        </div>
      </section>

      {/* Calendar */}
      <section className="pub-band pub-band-cream">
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
      <section id="built-for" className="pub-band pub-band-soft">
        <div className="pub-shell">
          <FadeInSection>
            <SectionHeading
              badge={audiences.badge}
              title={audiences.title}
              subtitle={audiences.subtitle}
            />
          </FadeInSection>
          <div
            className="mt-6 flex flex-wrap justify-center gap-2 sm:mt-8"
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
                className={`min-h-11 rounded-full px-4 py-2 text-sm font-semibold transition ${
                  activeAudience.id === audience.id
                    ? "bg-[#392A34] text-[#FFF8F3] shadow-md"
                    : "border border-[rgba(106,75,88,0.12)] bg-[rgba(255,252,248,0.8)] text-[#74606A] hover:bg-[rgba(255,252,248,0.95)]"
                }`}
              >
                {audience.tab}
              </button>
            ))}
          </div>
          <div
            className="pub-card mt-6 grid overflow-hidden sm:mt-8 lg:grid-cols-2"
            role="tabpanel"
            key={activeAudience.id}
          >
            <div className="flex flex-col p-5 sm:p-8">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#F36A4A]">
                {activeAudience.eyebrow}
              </p>
              <h3 className="mt-2.5 text-2xl font-semibold tracking-[-0.03em] text-[#392A34] sm:mt-3 sm:text-3xl">
                {activeAudience.title}
              </h3>
              <p className="mt-3 text-sm leading-6 text-[#74606A] sm:text-base sm:leading-7">
                {activeAudience.body}
              </p>
              <ul className="mt-5 space-y-2.5">
                {activeAudience.bullets.map((bullet) => (
                  <li
                    key={bullet}
                    className="flex items-start gap-2 text-sm font-medium leading-6 text-[#392A34]"
                  >
                    <Check
                      size={16}
                      className="mt-0.5 shrink-0 text-[#F36A4A]"
                      aria-hidden="true"
                    />
                    {bullet}
                  </li>
                ))}
              </ul>
              <Link
                href="/signup"
                className="pub-btn-primary mt-6 w-full sm:mt-7 sm:w-fit"
              >
                Make my first week
                <ArrowRight size={17} aria-hidden="true" />
              </Link>
            </div>
            <div className="relative min-h-[250px] bg-[#f0e7dc] sm:min-h-[280px] lg:min-h-full">
              <StaticImage
                src={activeAudience.image}
                alt={activeAudience.imageAlt}
                fill
                className="object-cover"
                sizes="(max-width: 1024px) 100vw, 50vw"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[rgba(57,42,52,0.78)] to-transparent p-4 pt-14 sm:p-5 sm:pt-16">
                <div className="grid grid-cols-3 gap-2 sm:gap-3">
                  {activeAudience.metrics.map(([value, label]) => (
                    <div
                      key={label}
                      className="rounded-xl border border-[rgba(255,248,243,0.22)] bg-[rgba(255,252,248,0.18)] px-1.5 py-2 text-center backdrop-blur sm:px-2"
                    >
                      <strong className="block text-sm font-bold text-[#FFF8F3] sm:text-base">
                        {value}
                      </strong>
                      <span className="block text-[10px] font-medium leading-tight text-[rgba(255,248,243,0.86)]">
                        {label}
                      </span>
                    </div>
                  ))}
                </div>
                <p className="mt-2 text-center text-[10px] text-[rgba(255,248,243,0.72)]">
                  Illustrative examples. Results vary.
                </p>
              </div>
            </div>
          </div>
          <div className="mt-5 flex flex-col justify-center gap-2.5 sm:mt-6 sm:flex-row sm:flex-wrap sm:gap-3">
            <Link
              href="/saas-marketing"
              className="pub-btn-ghost w-full text-sm sm:w-auto"
            >
              SaaS marketing →
            </Link>
            <Link
              href="/small-business-marketing"
              className="pub-btn-ghost w-full text-sm sm:w-auto"
            >
              Small business marketing →
            </Link>
          </div>
        </div>
      </section>

      {/* Comparison by industry */}
      <section id="examples" className="pub-band pub-band-cream">
        <div className="pub-shell">
          <FadeInSection>
            <SectionHeading
              badge={comparison.badge}
              title={comparison.title}
              subtitle={comparison.subtitle}
              align="left"
            />
          </FadeInSection>
          <div className="mt-6 sm:mt-8">
            <ComparisonShowcase />
          </div>
        </div>
      </section>

      {/* Platform pages */}
      <section className="pub-band pub-band-soft">
        <div className="pub-shell">
          <FadeInSection>
            <SectionHeading
              badge={platforms.badge}
              title={platforms.title}
              subtitle={platforms.subtitle}
            />
          </FadeInSection>
          <div className="pub-stagger mt-6 grid gap-3 sm:mt-8 sm:grid-cols-2 sm:gap-3.5 lg:grid-cols-3">
            {platforms.items.map((platform) => (
              <PlatformPageCard key={platform.id} {...platform} />
            ))}
          </div>
        </div>
      </section>

      {/* Fit check */}
      <section className="pub-band pub-band-lavender">
        <div className="pub-shell">
          <FadeInSection>
            <SectionHeading
              badge={fit.badge}
              title={fit.title}
              subtitle={fit.subtitle}
            />
          </FadeInSection>
          <div className="mt-7 grid gap-4 sm:mt-10 sm:gap-5 lg:grid-cols-2">
            <FadeInSection className="pub-card border-[rgba(180,80,60,0.15)] p-5 sm:p-8">
              <span className="rounded-full bg-[#fde8e4] px-3 py-1 text-xs font-bold uppercase tracking-[0.12em] text-[#c2410c]">
                Probably not
              </span>
              <h3 className="mt-4 text-xl font-semibold text-[#392A34]">
                This is not for you if…
              </h3>
              <ul className="mt-4 space-y-2.5 sm:mt-5 sm:space-y-3">
                {fit.no.map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-2.5 text-sm leading-6 text-[#74606A]"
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
            <FadeInSection className="pub-card border-[rgba(40,140,90,0.18)] p-5 sm:p-8">
              <span className="rounded-full bg-[#e4f7ec] px-3 py-1 text-xs font-bold uppercase tracking-[0.12em] text-[#16734b]">
                Sounds like you
              </span>
              <h3 className="mt-4 text-xl font-semibold text-[#392A34]">
                This is for you if…
              </h3>
              <ul className="mt-4 space-y-2.5 sm:mt-5 sm:space-y-3">
                {fit.yes.map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-2.5 text-sm leading-6 text-[#74606A]"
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
      <section id="pricing" className="pub-band pub-band-cream">
        <div className="pub-shell">
          <FadeInSection>
            <SectionHeading
              badge="Simple pricing"
              title="Simple plans. Keep consistency moving."
              subtitle="No agency retainer and no complicated seat maths. Choose the capacity your business needs."
            />
          </FadeInSection>
          <div className="mt-6 flex flex-col items-center sm:mt-10">
            <PricingPlans />
          </div>
          <p className="mx-auto mt-6 max-w-xl text-center text-sm text-[#74606A] sm:mt-8">
            Preview your first 2 posts from your website, then subscribe to
            Starter or Growth to unlock your calendar and publishing.{" "}
            <Link href="/pricing" className="font-semibold text-[#F36A4A]">
              Compare every plan
            </Link>
          </p>
        </div>
      </section>

      {/* Story */}
      <section id="story" className="pub-band pub-band-soft">
        <div className="pub-shell grid items-center gap-7 sm:gap-10 lg:grid-cols-[0.85fr_1.15fr]">
          <FadeInSection className="pub-card flex flex-col items-center justify-center p-7 text-center sm:p-10">
            <StaticImage
              src="/brand/brandforge-app-icon-128.webp"
              alt=""
              width={96}
              height={96}
              className="rounded-[22px] shadow-[0_16px_40px_rgba(243,106,74,0.25)]"
            />
            <p className="mt-4 text-sm font-semibold text-[#74606A] sm:mt-5">
              Built for the people doing the work.
            </p>
          </FadeInSection>
          <FadeInSection>
            <span className="pub-badge">{story.badge}</span>
            <h2 className="pub-section-title mt-4">{story.title}</h2>
            {story.paragraphs.map((paragraph) => (
              <p
                key={paragraph.slice(0, 24)}
                className="mt-4 text-[15px] leading-7 text-[#74606A] sm:text-base"
              >
                {paragraph}
              </p>
            ))}
            <blockquote className="mt-5 border-l-4 border-[#F36A4A] pl-4 text-base font-medium leading-7 text-[#392A34] sm:mt-6 sm:pl-5 sm:text-lg sm:leading-8">
              {story.quote}
            </blockquote>
            <div className="mt-5">
              <strong className="block text-sm text-[#392A34]">
                The BrandForge team
              </strong>
              <span className="text-xs text-[#9a8790]">
                Building a calmer way to grow
              </span>
            </div>
          </FadeInSection>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="pub-band pub-band-cream">
        <div className="pub-shell grid gap-7 sm:gap-10 lg:grid-cols-[0.9fr_1.1fr]">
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
                  className="pub-card group p-4 sm:p-5"
                  open={index === 0}
                >
                  <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-left text-[15px] font-semibold text-[#392A34] sm:min-h-0 sm:text-base">
                    <span>{faq.question}</span>
                    <span className="grid size-7 shrink-0 place-items-center rounded-full bg-[rgba(243,106,74,0.1)] text-lg leading-none text-[#F36A4A] transition group-open:rotate-45">
                      +
                    </span>
                  </summary>
                  <p className="mt-2.5 text-sm leading-6 text-[#74606A] sm:mt-3 sm:leading-7">
                    {faq.answer}
                  </p>
                </details>
              </FadeInSection>
            ))}
          </div>
        </div>
      </section>

      {/* Early access feedback */}
      <section className="pub-band pub-band-blush">
        <div className="pub-shell">
          <FadeInSection>
            <SectionHeading
              badge="Early access feedback"
              title="Less second-guessing. More “that is ready.”"
              subtitle="Notes from early UK small-business testers during private beta."
            />
          </FadeInSection>
          <div className="pub-stagger mt-7 grid gap-4 sm:mt-10 sm:gap-5 md:grid-cols-3">
            {testimonials.map((item) => (
              <FadeInSection key={item.role} className="pub-card p-5 sm:p-6">
                <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#F36A4A]">
                  Private beta feedback
                </p>
                <blockquote className="mt-3 text-base font-medium leading-7 text-[#392A34]">
                  “{item.quote}”
                </blockquote>
                <p className="mt-4 text-sm font-semibold text-[#74606A]">
                  {item.role} · UK beta tester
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
