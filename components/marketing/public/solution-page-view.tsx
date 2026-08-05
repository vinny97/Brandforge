import type { SolutionContent } from "@/lib/marketing/content/solutions";
import { CtaSection } from "./cta-section";
import { FadeInSection } from "./fade-in-section";
import { PublicShell } from "./public-shell";
import { SectionHeading } from "./section-heading";
import { marketingEvents } from "@/lib/marketing/analytics";

export function SolutionPageView({ solution }: { solution: SolutionContent }) {
  return (
    <PublicShell>
      <section className="relative overflow-hidden bg-gradient-to-b from-[#FFF1E8] via-[#FCE7DA] to-[#FFF8F3] pb-12 pt-14 sm:pt-20">
        <div className="pub-shell relative z-10 max-w-3xl">
          <div className="pub-hero-animate">
            <span className="pub-badge">{solution.badge}</span>
            <h1 className="pub-serif mt-5 text-[clamp(2.4rem,5.2vw,3.8rem)] text-[#392A34]">
              {solution.heroTitle}{" "}
              {solution.heroHighlight ? (
                <span className="italic text-[#F36A4A]">
                  {solution.heroHighlight}
                </span>
              ) : null}
            </h1>
            <p className="mt-5 max-w-2xl text-lg leading-8 text-[#74606A]">
              {solution.heroBody}
            </p>
          </div>
        </div>
      </section>

      <section className="pub-band pub-band-cream">
        <div className="pub-shell">
          <FadeInSection>
            <SectionHeading
              badge="The problem"
              title="What gets in the way"
              align="left"
            />
          </FadeInSection>
          <div className="pub-stagger mt-8 grid gap-4 md:grid-cols-3">
            {solution.painPoints.map((item) => (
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

      <section className="pub-band pub-band-soft">
        <div className="pub-shell">
          <FadeInSection>
            <SectionHeading
              badge="Outcomes"
              title="What BrandForge makes easier"
              align="left"
            />
          </FadeInSection>
          <div className="pub-stagger mt-8 grid gap-4 md:grid-cols-3">
            {solution.outcomes.map((item) => (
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

      <section className="pub-band pub-band-lavender">
        <div className="pub-shell">
          <FadeInSection>
            <SectionHeading
              badge="Use cases"
              title="Built for the work you already do"
            />
          </FadeInSection>
          <div className="pub-stagger mt-8 grid gap-4 sm:grid-cols-2">
            {solution.useCases.map((item) => (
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

      <CtaSection
        title={solution.ctaTitle}
        body={solution.ctaBody}
        ctaLabel="Generate my first posts"
        source={`solution_${solution.id}`}
        eventName={marketingEvents.solutionPageCta}
      />
    </PublicShell>
  );
}
