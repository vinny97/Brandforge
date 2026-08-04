import Image from "next/image";
import Link from "next/link";
import {
  SiFacebook,
  SiInstagram,
  SiTiktok,
  SiX,
  SiYoutube,
} from "react-icons/si";
import { FaLinkedin } from "react-icons/fa6";
import type { PlatformContent } from "@/lib/marketing/content/platforms";
import { platforms } from "@/lib/marketing/content/platforms";
import { CtaSection } from "./cta-section";
import { FadeInSection } from "./fade-in-section";
import { PublicShell } from "./public-shell";
import { SectionHeading } from "./section-heading";
import { marketingEvents } from "@/lib/marketing/analytics";

const icons = {
  instagram: SiInstagram,
  tiktok: SiTiktok,
  x: SiX,
  linkedin: FaLinkedin,
  youtube: SiYoutube,
  facebook: SiFacebook,
} as const;

export function PlatformPageView({ platform }: { platform: PlatformContent }) {
  const Icon = icons[platform.id];
  const others = platforms.filter((item) => item.id !== platform.id);

  return (
    <PublicShell>
      <section className="relative overflow-hidden pb-12 pt-14 sm:pt-20">
        <div className="pub-hero-scene opacity-60" aria-hidden="true" />
        <div className="pub-shell relative z-10 max-w-3xl">
          <div className="pub-hero-animate">
            <span className="pub-badge">
              <Icon size={12} color={platform.colour} aria-hidden="true" />
              {platform.badge}
            </span>
            <h1 className="pub-serif mt-5 text-[clamp(2.4rem,5.2vw,3.8rem)] text-[#2a211c]">
              {platform.heroTitle}{" "}
              {platform.heroHighlight ? (
                <span className="italic text-[#e85d3b]">
                  {platform.heroHighlight}
                </span>
              ) : null}
            </h1>
            <p className="mt-5 max-w-2xl text-lg leading-8 text-[#6f625a]">
              {platform.heroBody}
            </p>
          </div>
        </div>
      </section>

      <section className="py-14 sm:py-16">
        <div className="pub-shell">
          <FadeInSection>
            <SectionHeading
              badge="What BrandForge creates"
              title={`Built for ${platform.name}`}
              subtitle="Formats and angles that match how this platform actually works."
              align="left"
            />
          </FadeInSection>
          <div className="pub-stagger mt-8 grid gap-4 md:grid-cols-3">
            {platform.creates.map((item) => (
              <FadeInSection key={item.title} className="pub-card p-5 sm:p-6">
                <h3 className="text-lg font-semibold text-[#2a211c]">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-6 text-[#6f625a]">
                  {item.body}
                </p>
              </FadeInSection>
            ))}
          </div>
        </div>
      </section>

      <section className="py-14 sm:py-16">
        <div className="pub-shell">
          <FadeInSection>
            <SectionHeading
              badge="Why it matters"
              title={`Why ${platform.name} still deserves a plan`}
              align="left"
            />
          </FadeInSection>
          <div className="pub-stagger mt-8 grid gap-4 md:grid-cols-3">
            {platform.whyMatters.map((item) => (
              <FadeInSection key={item.title} className="pub-card p-5 sm:p-6">
                <h3 className="text-lg font-semibold text-[#2a211c]">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-6 text-[#6f625a]">
                  {item.body}
                </p>
              </FadeInSection>
            ))}
          </div>
        </div>
      </section>

      <section className="py-14 sm:py-16">
        <div className="pub-shell">
          <FadeInSection>
            <SectionHeading
              badge="Examples"
              title="Content examples"
              subtitle="Realistic concepts you can adapt to your brand."
            />
          </FadeInSection>
          <div className="pub-stagger mt-8 grid gap-5 md:grid-cols-3">
            {platform.examples.map((example) => (
              <FadeInSection
                key={example.title}
                className="pub-card overflow-hidden"
              >
                <div className="relative aspect-[4/3] bg-[#f0e7dc]">
                  <Image
                    src={example.image}
                    alt={example.imageAlt}
                    fill
                    className="object-cover"
                    sizes="(max-width: 768px) 100vw, 33vw"
                  />
                </div>
                <div className="p-5">
                  <h3 className="text-lg font-semibold text-[#2a211c]">
                    {example.title}
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-[#6f625a]">
                    {example.body}
                  </p>
                </div>
              </FadeInSection>
            ))}
          </div>
        </div>
      </section>

      <section className="py-14 sm:py-16">
        <div className="pub-shell grid gap-10 lg:grid-cols-2">
          <div>
            <FadeInSection>
              <SectionHeading
                badge="Adaptation"
                title={`How BrandForge adapts for ${platform.name}`}
                align="left"
              />
            </FadeInSection>
            <div className="mt-6 space-y-3">
              {platform.adapts.map((item) => (
                <FadeInSection key={item.title} className="pub-card p-5">
                  <h3 className="font-semibold text-[#2a211c]">{item.title}</h3>
                  <p className="mt-1.5 text-sm leading-6 text-[#6f625a]">
                    {item.body}
                  </p>
                </FadeInSection>
              ))}
            </div>
          </div>
          <div>
            <FadeInSection>
              <SectionHeading
                badge="Strategy"
                title="Suggested posting strategy"
                align="left"
              />
            </FadeInSection>
            <div className="mt-6 space-y-3">
              {platform.strategy.map((item, index) => (
                <FadeInSection key={item.title} className="pub-card p-5">
                  <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#e85d3b]">
                    Tip 0{index + 1}
                  </p>
                  <h3 className="mt-2 font-semibold text-[#2a211c]">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-6 text-[#6f625a]">
                    {item.body}
                  </p>
                </FadeInSection>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="py-10">
        <div className="pub-shell">
          <FadeInSection>
            <p className="text-center text-sm font-semibold text-[#6f625a]">
              Explore other platforms
            </p>
          </FadeInSection>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {others.map((item) => (
              <Link key={item.id} href={item.href} className="pub-btn-ghost">
                {item.name}
              </Link>
            ))}
          </div>
        </div>
      </section>

      <CtaSection
        title={platform.ctaTitle}
        body={platform.ctaBody}
        ctaLabel="Generate My Content"
        source={`platform_${platform.id}`}
        eventName={marketingEvents.platformPageCta}
      />
    </PublicShell>
  );
}
