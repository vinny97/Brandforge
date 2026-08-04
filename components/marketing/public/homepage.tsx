import Image from "next/image";
import { homepageContent } from "@/lib/marketing/content/homepage";
import { CtaSection } from "./cta-section";
import { FadeInSection } from "./fade-in-section";
import { HeroWebsiteInput } from "./hero-website-input";
import { PlatformIconRow } from "./platform-icon-row";
import { PlatformPageCard } from "./platform-page-card";
import { PublicShell } from "./public-shell";
import { ScrollingContentRail } from "./scrolling-content-rail";
import { SectionHeading } from "./section-heading";
import { StepCard } from "./step-card";
import { WeeklyCalendarPreview } from "./weekly-calendar-preview";
import { marketingEvents } from "@/lib/marketing/analytics";

const stepImages = [
  "/launch-content/instagram/dashboard.png",
  "/launch-content/instagram/campaign-workspace.png",
  "/staging/calendar/pulseboard/day-5-launch.webp",
] as const;

export function PublicHomepage() {
  const { hero, steps, platforms, calendar, finalCta, contentRail } =
    homepageContent;

  return (
    <PublicShell>
      {/* Hero */}
      <section className="relative overflow-hidden pb-8 pt-10 sm:pb-12 sm:pt-16">
        <div className="pub-hero-scene" aria-hidden="true" />
        <div className="pub-shell relative z-10">
          <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
            <div className="pub-hero-animate max-w-xl">
              <span className="pub-badge">✦ {hero.badge}</span>
              <h1 className="pub-serif mt-5 text-[clamp(2.8rem,6.5vw,4.75rem)] text-[#2a211c]">
                {hero.titleLead}{" "}
                <span className="italic text-[#e85d3b]">{hero.titleAccent}</span>
              </h1>
              <p className="mt-5 max-w-lg text-base leading-7 text-[#6f625a] sm:text-lg sm:leading-8">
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
              <PlatformIconRow
                label={hero.worksWithLabel}
                className="mt-6"
              />
            </div>
            <div
              className="relative mx-auto hidden min-h-[460px] w-full max-w-[520px] lg:block"
              aria-hidden="true"
            >
              <div className="pub-float absolute inset-x-6 top-0 overflow-hidden rounded-[1.75rem] border border-white/60 shadow-[0_40px_100px_rgba(90,50,30,0.16)]">
                <div className="relative aspect-[4/5] bg-[#f0e7dc]">
                  <Image
                    src="/staging/audiences/shops-coffee.webp"
                    alt=""
                    fill
                    priority
                    className="object-cover"
                    sizes="520px"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#2a211c]/45 via-transparent to-transparent" />
                  <div className="absolute bottom-4 left-4 right-4 rounded-2xl border border-white/40 bg-white/85 p-3 backdrop-blur">
                    <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#e85d3b]">
                      This week
                    </p>
                    <p className="mt-1 text-sm font-semibold text-[#2a211c]">
                      7 posts ready to review
                    </p>
                  </div>
                </div>
              </div>
              <div className="absolute -left-2 bottom-10 w-44 rounded-2xl border border-white/70 bg-white/95 p-3 shadow-[0_20px_40px_rgba(90,50,30,0.12)]">
                <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#8a7f76]">
                  Instagram
                </p>
                <p className="mt-1 text-xs font-semibold leading-5 text-[#2a211c]">
                  Small rituals. Big impact.
                </p>
              </div>
              <div className="absolute -right-1 top-16 w-40 rounded-2xl border border-white/70 bg-white/95 p-3 shadow-[0_20px_40px_rgba(90,50,30,0.12)]">
                <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#8a7f76]">
                  LinkedIn
                </p>
                <p className="mt-1 text-xs font-semibold leading-5 text-[#2a211c]">
                  Clarity beats volume.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Content rail */}
      <ScrollingContentRail items={[...contentRail]} />

      {/* Three steps */}
      <section id="how-it-works" className="py-16 sm:py-20">
        <div className="pub-shell">
          <FadeInSection>
            <SectionHeading
              badge={steps.badge}
              title={
                <>
                  Three simple <em className="accent">steps</em>
                </>
              }
              subtitle={steps.subtitle}
            />
          </FadeInSection>
          <div className="pub-stagger mt-10 grid gap-5 md:grid-cols-3">
            {steps.items.map((step, index) => (
              <StepCard
                key={step.number}
                number={step.number}
                title={step.title}
                body={step.body}
                image={stepImages[index]}
                imageAlt=""
              />
            ))}
          </div>
        </div>
      </section>

      {/* Platform teasers */}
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

      {/* Weekly calendar */}
      <section className="py-16 sm:py-20">
        <div className="pub-shell">
          <FadeInSection>
            <SectionHeading
              badge={calendar.badge}
              title={calendar.title}
              subtitle={calendar.subtitle}
            />
          </FadeInSection>
          <div className="mt-10">
            <WeeklyCalendarPreview days={[...calendar.days]} />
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
