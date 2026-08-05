import Link from "next/link";
import type { FeatureContent } from "@/lib/marketing/content/features";
import { features } from "@/lib/marketing/content/features";
import { CtaSection } from "./cta-section";
import { FadeInSection } from "./fade-in-section";
import { PublicShell } from "./public-shell";
import { SectionHeading } from "./section-heading";
import { marketingEvents } from "@/lib/marketing/analytics";

export function FeaturePageView({ feature }: { feature: FeatureContent }) {
  const others = features.filter((item) => item.id !== feature.id);

  return (
    <PublicShell>
      <section className="relative overflow-hidden bg-gradient-to-b from-[#FFF1E8] via-[#FCE7DA] to-[#FFF8F3] pb-12 pt-14 sm:pt-20">
        <div className="pub-shell relative z-10 max-w-3xl">
          <div className="pub-hero-animate">
            <span className="pub-badge">{feature.badge}</span>
            <h1 className="pub-serif mt-5 text-[clamp(2.4rem,5.2vw,3.8rem)] text-[#392A34]">
              {feature.heroTitle}{" "}
              {feature.heroHighlight ? (
                <span className="italic text-[#F36A4A]">
                  {feature.heroHighlight}
                </span>
              ) : null}
            </h1>
            <p className="mt-5 max-w-2xl text-lg leading-8 text-[#74606A]">
              {feature.heroBody}
            </p>
            <p className="mt-4 max-w-2xl rounded-2xl border border-[rgba(106,75,88,0.12)] bg-[rgba(255,252,248,0.85)] px-4 py-3 text-sm font-medium leading-6 text-[#392A34]">
              {feature.promise}
            </p>
          </div>
        </div>
      </section>

      {feature.sections.map((section, index) => (
        <section
          key={section.badge}
          className={`pub-band ${index % 2 === 0 ? "pub-band-cream" : "pub-band-soft"}`}
        >
          <div className="pub-shell">
            <FadeInSection>
              <SectionHeading
                badge={section.badge}
                title={section.title}
                subtitle={section.body}
                align="left"
              />
            </FadeInSection>
            <div className="pub-stagger mt-8 grid gap-4 md:grid-cols-2">
              {section.items.map((item) => (
                <FadeInSection key={item.title} className="pub-card p-5 sm:p-6">
                  <h3 className="text-lg font-semibold text-[#392A34]">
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
      ))}

      <section className="pub-band pub-band-lavender">
        <div className="pub-shell">
          <FadeInSection>
            <SectionHeading
              badge="What it looks like"
              title="A connected product story"
              subtitle="Each feature is a step in one system: learn the business, create the work, approve it, then schedule or automate."
            />
          </FadeInSection>
          <div className="pub-stagger mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {feature.proof.map((item) => (
              <FadeInSection key={item.title} className="pub-card p-5 sm:p-6">
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#F36A4A]">
                  {item.title}
                </p>
                <p className="mt-3 text-sm leading-6 text-[#74606A]">
                  {item.body}
                </p>
              </FadeInSection>
            ))}
          </div>
        </div>
      </section>

      <section className="pub-band pub-band-cream py-10">
        <div className="pub-shell">
          <p className="text-center text-sm font-semibold text-[#74606A]">
            Explore more of the system
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {others.map((item) => (
              <Link key={item.id} href={item.href} className="pub-btn-ghost">
                {item.name}
              </Link>
            ))}
            <Link href="/how-it-works" className="pub-btn-ghost">
              Full journey
            </Link>
          </div>
        </div>
      </section>

      <CtaSection
        title={feature.ctaTitle}
        body={feature.ctaBody}
        ctaLabel="Generate my first posts"
        source={`feature_${feature.id}`}
        eventName={marketingEvents.finalCtaClick}
      />
    </PublicShell>
  );
}
