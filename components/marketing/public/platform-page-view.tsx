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
import { StaticImage } from "./static-image";
import { marketingEvents } from "@/lib/marketing/analytics";

const icons = {
  instagram: SiInstagram,
  tiktok: SiTiktok,
  x: SiX,
  linkedin: FaLinkedin,
  youtube: SiYoutube,
  facebook: SiFacebook,
} as const;

/** Soft world wash per channel — muted, not full brand colour dumps */
const platformWash: Record<
  PlatformContent["id"],
  { hero: string; accent: string }
> = {
  instagram: {
    hero: "linear-gradient(165deg, #FFF8F3 0%, #FCE7DA 42%, #F4C4CB 100%)",
    accent: "#E1306C",
  },
  tiktok: {
    hero: "linear-gradient(165deg, #FFF8F3 0%, #F4EEF7 48%, #E8E0F2 100%)",
    accent: "#392A34",
  },
  x: {
    hero: "linear-gradient(165deg, #FFF8F3 0%, #FFF1E8 50%, #F7EDE4 100%)",
    accent: "#392A34",
  },
  linkedin: {
    hero: "linear-gradient(165deg, #FFF8F3 0%, #EAF2F8 48%, #D8E8F4 100%)",
    accent: "#0A66C2",
  },
  youtube: {
    hero: "linear-gradient(165deg, #FFF8F3 0%, #FCE7DA 40%, #F4C4CB 100%)",
    accent: "#FF0033",
  },
  facebook: {
    hero: "linear-gradient(165deg, #FFF8F3 0%, #EAF4FA 48%, #D6EAF6 100%)",
    accent: "#1877F2",
  },
};

export function PlatformPageView({ platform }: { platform: PlatformContent }) {
  const Icon = icons[platform.id];
  const others = platforms.filter((item) => item.id !== platform.id);
  const wash = platformWash[platform.id];

  return (
    <PublicShell>
      <section
        className="relative overflow-hidden pb-12 pt-14 sm:pt-20"
        style={{ background: wash.hero }}
      >
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-b from-transparent to-[#FFF8F3]"
          aria-hidden="true"
        />
        <div className="pub-shell relative z-10 max-w-3xl">
          <div className="pub-hero-animate">
            <span className="pub-badge">
              <Icon size={12} color={wash.accent} aria-hidden="true" />
              {platform.badge}
            </span>
            <h1 className="pub-serif mt-5 text-[clamp(2.4rem,5.2vw,3.8rem)] text-[#392A34]">
              {platform.heroTitle}{" "}
              {platform.heroHighlight ? (
                <span className="italic text-[#F36A4A]">
                  {platform.heroHighlight}
                </span>
              ) : null}
            </h1>
            <p className="mt-5 max-w-2xl text-lg leading-8 text-[#74606A]">
              {platform.heroBody}
            </p>
          </div>
        </div>
      </section>

      <section className="pub-band pub-band-cream">
        <div className="pub-shell">
          <FadeInSection>
            <SectionHeading
              badge={`What BrandForge prepares for ${platform.shortName}`}
              title={`Built for the way ${platform.name} actually works`}
              subtitle={platform.teaser}
              align="left"
            />
          </FadeInSection>
          <div className="pub-stagger mt-8 grid gap-4 md:grid-cols-3">
            {platform.creates.map((item) => (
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
              badge="Why this channel"
              title={`When ${platform.name} is worth the plan`}
              align="left"
            />
          </FadeInSection>
          <div className="pub-stagger mt-8 grid gap-4 md:grid-cols-3">
            {platform.whyMatters.map((item) => (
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

      <section className="pub-band pub-band-warm">
        <div className="pub-shell">
          <FadeInSection>
            <SectionHeading
              badge="Examples"
              title={`${platform.shortName} examples rooted in real businesses`}
              subtitle="Specific posts and packages, not generic motivational filler."
            />
          </FadeInSection>
          <div className="pub-stagger mt-8 grid gap-5 md:grid-cols-3">
            {platform.examples.map((example) => (
              <FadeInSection
                key={example.title}
                className="pub-card overflow-hidden"
              >
                <div className="relative aspect-[4/3] bg-[#f0e7dc]">
                  <StaticImage
                    src={example.image}
                    alt={example.imageAlt}
                    fill
                    className="object-cover"
                    sizes="(max-width: 768px) 100vw, 33vw"
                  />
                </div>
                <div className="p-5">
                  <h3 className="text-lg font-semibold text-[#392A34]">
                    {example.title}
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-[#74606A]">
                    {example.body}
                  </p>
                </div>
              </FadeInSection>
            ))}
          </div>
        </div>
      </section>

      <section className="pub-band pub-band-lavender">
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
                  <h3 className="font-semibold text-[#392A34]">{item.title}</h3>
                  <p className="mt-1.5 text-sm leading-6 text-[#74606A]">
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
                  <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#F36A4A]">
                    Tip 0{index + 1}
                  </p>
                  <h3 className="mt-2 font-semibold text-[#392A34]">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-6 text-[#74606A]">
                    {item.body}
                  </p>
                </FadeInSection>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="pub-band pub-band-cream py-10">
        <div className="pub-shell">
          <FadeInSection>
            <p className="text-center text-sm font-semibold text-[#74606A]">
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
        ctaLabel="Generate my first posts"
        source={`platform_${platform.id}`}
        eventName={marketingEvents.platformPageCta}
      />
    </PublicShell>
  );
}
