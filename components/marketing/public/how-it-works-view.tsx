import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { howItWorksContent } from "@/lib/marketing/content/how-it-works";
import { CtaSection } from "./cta-section";
import { FadeInSection } from "./fade-in-section";
import { HeroWebsiteInput } from "./hero-website-input";
import { PublicShell } from "./public-shell";
import { SectionHeading } from "./section-heading";
import { StaticImage } from "./static-image";
import { marketingEvents } from "@/lib/marketing/analytics";

export function HowItWorksView() {
  const content = howItWorksContent;

  return (
    <PublicShell
      transparentNav
      preloadImage={content.hero.image}
    >
      <section className="pub-hero pub-hero-under-nav pb-14 pt-[5.5rem] sm:pb-20 sm:pt-28">
        <div className="pub-hero-scene" aria-hidden="true">
          <div className="pub-hero-scene-image">
            <StaticImage
              src={content.hero.image}
              alt=""
              fill
              priority
              sizes="(max-width: 768px) 100vw, 1600px"
              className="object-cover object-[center_42%]"
            />
          </div>
          <div className="pub-hero-scene-fade" />
        </div>

        <div className="pub-shell relative z-10 flex min-h-[min(62vh,600px)] flex-col justify-center">
          <div className="pub-hero-animate max-w-3xl">
            <span className="pub-badge">{content.hero.badge}</span>
            <h1 className="pub-serif mt-5 text-[clamp(2.5rem,5.5vw,4rem)] text-[#392A34]">
              {content.hero.title}
            </h1>
            <p className="mt-5 max-w-2xl text-lg leading-8 text-[#74606A]">
              {content.hero.body}
            </p>
            <div className="mt-8 flex flex-col gap-4 sm:flex-row sm:items-center">
              <Link href="/signup" className="pub-btn-primary w-fit">
                {content.hero.ctaLabel}
                <ArrowRight size={17} aria-hidden="true" />
              </Link>
            </div>
            <div className="mt-6 max-w-xl">
              <HeroWebsiteInput
                source="how_it_works_hero"
                eventName={marketingEvents.howItWorksCta}
              />
            </div>
          </div>
        </div>
      </section>

      <section className="pub-band pub-band-cream">
        <div className="pub-shell">
          <FadeInSection>
            <SectionHeading
              badge="The journey"
              title={
                <>
                  From website to <em className="accent">published</em>
                </>
              }
              subtitle="A clear path from first scan to a calendar that keeps moving."
              align="left"
            />
          </FadeInSection>

          <ol className="relative mt-12 space-y-6 before:absolute before:bottom-4 before:left-[1.35rem] before:top-4 before:w-px before:bg-[rgba(243,106,74,0.22)] sm:before:left-[1.6rem]">
            {content.steps.map((step) => (
              <FadeInSection key={step.id} as="li">
                <div
                  id={step.id}
                  className="pub-card relative grid gap-4 p-5 sm:grid-cols-[auto_1fr] sm:gap-6 sm:p-7"
                >
                  <span className="relative z-10 grid size-11 place-items-center rounded-2xl bg-gradient-to-br from-[#F47A5A] to-[#EA5C48] text-sm font-bold text-[#fffaf7] shadow-[0_10px_24px_rgba(234,92,72,0.28)] sm:size-12">
                    {step.number}
                  </span>
                  <div>
                    <h3 className="text-xl font-semibold tracking-[-0.03em] text-[#392A34] sm:text-2xl">
                      {step.title}
                    </h3>
                    <p className="mt-2 max-w-2xl text-sm leading-7 text-[#74606A] sm:text-base">
                      {step.body}
                    </p>
                  </div>
                </div>
              </FadeInSection>
            ))}
          </ol>
        </div>
      </section>

      <section className="pub-band pub-band-soft">
        <div className="pub-shell">
          <FadeInSection>
            <SectionHeading
              badge={content.creates.badge}
              title={content.creates.title}
              subtitle={content.creates.subtitle}
            />
          </FadeInSection>
          <div className="pub-stagger mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {content.creates.items.map((item) => (
              <FadeInSection key={item.title} className="pub-card p-5 sm:p-6">
                <h3 className="text-lg font-semibold tracking-[-0.02em] text-[#392A34]">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-6 text-[#74606A]">
                  {item.body}
                </p>
              </FadeInSection>
            ))}
          </div>
        </div>
      </section>

      <section className="pub-band pub-band-lavender">
        <div className="pub-shell">
          <FadeInSection>
            <SectionHeading
              badge={content.why.badge}
              title={content.why.title}
            />
          </FadeInSection>
          <div className="pub-stagger mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {content.why.items.map((item, index) => (
              <FadeInSection
                key={item.title}
                className={`pub-card p-5 sm:p-6 ${index === content.why.items.length - 1 ? "md:col-span-2 lg:col-span-1" : ""}`}
              >
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#F36A4A]">
                  0{index + 1}
                </p>
                <h3 className="mt-3 text-lg font-semibold tracking-[-0.02em] text-[#392A34]">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-6 text-[#74606A]">
                  {item.body}
                </p>
              </FadeInSection>
            ))}
          </div>
        </div>
      </section>

      <CtaSection
        title={content.cta.title}
        body={content.cta.body}
        ctaLabel={content.cta.ctaLabel}
        source="how_it_works_final"
        eventName={marketingEvents.howItWorksCta}
      />
    </PublicShell>
  );
}
