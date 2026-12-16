import type { Metadata } from "next";
import Link from "next/link";
import { Check, Sparkles } from "lucide-react";
import { PublicShell } from "@/components/marketing/public/public-shell";
import { FadeInSection } from "@/components/marketing/public/fade-in-section";
import { WaitlistForm } from "@/components/marketing/public/waitlist-form";
import { launchConfig } from "@/lib/config/launch";

export const metadata: Metadata = {
  title: "Founding Rate — Starter Locked at £11.99/mo for Life",
  description:
    "BrandForge is live now. Early customers lock in Starter at £11.99/mo for life — preview your brand free from your website.",
  alternates: {
    canonical: "/waitlist",
  },
};

export default function WaitlistPage() {
  return (
    <PublicShell hideLaunchBanner>
      <section className="relative overflow-hidden pb-16 pt-12 sm:pb-24 sm:pt-16">
        <div className="pub-hero-scene opacity-55" aria-hidden="true" />
        <div className="pub-shell relative z-10">
          <FadeInSection className="mx-auto max-w-2xl text-center">
            <span className="pub-badge">
              <Sparkles size={13} aria-hidden="true" />
              {launchConfig.foundingOffer.badge}
            </span>
            <h1 className="pub-serif mt-5 text-[clamp(2.3rem,6vw,4rem)] leading-[1.04] text-[#392A34]">
              BrandForge is live — lock in Starter at{" "}
              <em className="italic text-[#F36A4A]">£11.99/mo for life.</em>
            </h1>
            <p className="mx-auto mt-4 max-w-xl text-base leading-7 text-[#74606A] sm:text-lg">
              Ready to get started today? Preview your brand free or sign up
              directly to claim the founding Starter rate. Or leave your email
              below for product updates.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/signup?plan=STARTER&billing=monthly"
                className="pub-btn-primary"
              >
                Claim Starter at £11.99/mo
              </Link>
              <Link href="/" className="pub-btn-ghost">
                Preview my website first
              </Link>
            </div>
          </FadeInSection>

          <div className="mx-auto mt-10 grid max-w-5xl items-start gap-6 lg:mt-12 lg:grid-cols-[1.15fr_0.85fr] lg:gap-8">
            <FadeInSection>
              <WaitlistForm source="waitlist_page" />
            </FadeInSection>

            <FadeInSection className="pub-card bg-[rgba(255,244,238,0.88)] p-6 sm:p-8">
              <span className="pub-badge">{launchConfig.foundingOffer.badge}</span>
              <h2 className="pub-serif mt-4 text-2xl text-[#392A34] sm:text-3xl">
                {launchConfig.foundingOffer.headline}
              </h2>
              <p className="mt-2.5 text-sm leading-6 text-[#74606A]">
                We&apos;re opening BrandForge to our waitlist first so early
                founders get hands-on support and locked-in pricing.
              </p>

              <ul className="mt-6 space-y-4">
                {launchConfig.foundingOffer.perks.map((perk) => (
                  <li key={perk.title} className="flex items-start gap-3">
                    <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-[#F36A4A]/15 text-[#F36A4A]">
                      <Check size={14} aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-sm font-bold text-[#392A34]">
                        {perk.title}
                      </p>
                      <p className="mt-0.5 text-sm leading-5 text-[#74606A]">
                        {perk.description}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>

              <div className="mt-6 border-t border-[rgba(106,75,88,0.12)] pt-5 text-xs text-[#74606A]">
                Want to see how the workflow fits your business first?{" "}
                <Link
                  href="/how-it-works"
                  className="font-semibold text-[#F36A4A] underline-offset-4 hover:underline"
                >
                  Explore how BrandForge works →
                </Link>
              </div>
            </FadeInSection>
          </div>
        </div>
      </section>
    </PublicShell>
  );
}
