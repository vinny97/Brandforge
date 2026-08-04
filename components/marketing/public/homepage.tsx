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
      <section className="pub-hero min-h-[min(88vh,780px)] pb-10 pt-10 sm:pb-16 sm:pt-14 lg:min-h-[min(92vh,820px)]">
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

        <div className="pub-shell relative z-10 flex min-h-[min(70vh,640px)] flex-col justify-center lg:min-h-[560px]">
          <div className="pub-hero-animate mx-auto w-full max-w-2xl text-center">
            <span className="pub-badge">✦ {hero.badge}</span>
            <h1 className="pub-serif mt-5 text-[clamp(2.8rem,6.5vw,4.75rem)] text-[#2a211c]">
              {hero.titleLead}{" "}
              <span className="italic text-[#e85d3b]">{hero.titleAccent}</span>
            </h1>
            <p className="mx-auto mt-5 max-w-lg text-base leading-7 text-[#6f625a] sm:text-lg sm:leading-8">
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
            <PlatformIconRow
              label={hero.worksWithLabel}
              className="mt-6 justify-center"
            />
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
