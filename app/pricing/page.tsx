import type { Metadata } from "next";
import { PricingPlans } from "@/components/marketing/pricing-plans";
import { PublicShell } from "@/components/marketing/public/public-shell";
import { CtaSection } from "@/components/marketing/public/cta-section";
import { FadeInSection } from "@/components/marketing/public/fade-in-section";

export const metadata: Metadata = {
  title: "Pricing",
  description:
    "Choose BrandForge Starter or Growth to unlock your content calendar, scheduling and publishing. Simple plans for founders and small businesses.",
  alternates: {
    canonical: "/pricing",
  },
};

export default function PricingPage() {
  return (
    <PublicShell>
      <section className="relative overflow-hidden bg-gradient-to-b from-[#fff2e8] via-[#fff8f3] to-[#fff8f3] pb-10 pt-14 sm:pt-20">
        <div className="pub-shell relative z-10">
          <FadeInSection className="mx-auto max-w-2xl text-center">
            <span className="pub-badge">Pricing</span>
            <h1 className="pub-serif mt-5 text-[clamp(2.4rem,5vw,3.6rem)] text-[#392A34]">
              Simple pricing for{" "}
              <em className="italic text-[#F36A4A]">smarter publishing</em>
            </h1>
            <p className="mt-4 text-base leading-7 text-[#74606A] sm:text-lg">
              Start with 2 free preview posts from your website. Subscribe to
              Starter or Growth to unlock +20 more ideas, scheduling,
              publishing and ongoing generation.
            </p>
          </FadeInSection>
          <div className="mt-10 flex flex-col items-center">
            <PricingPlans />
          </div>
          <div className="mx-auto mt-8 max-w-2xl space-y-3 text-center text-sm text-[#74606A]">
            <p>
              Annual prices show the monthly equivalent and are billed yearly.
              Switch the toggle to see monthly pricing.
            </p>
            <p>
              Credits power generation. Image posts use fewer credits than
              carousels, slideshows or AI video. Exact usage appears before you
              confirm each job in the product.
            </p>
            <p>
              Starter includes five channel connections. Direct publishing is
              production-ready first for Instagram and TikTok. Other connected
              channels can still be planned and prepared in BrandForge.
            </p>
            <p>
              Need extra capacity? Buy a one-time credit pack from billing.
              Purchased credits never expire.
            </p>
          </div>
        </div>
      </section>
      <CtaSection
        title="Start with your website. Leave with posts to review."
        body="Free website preview first. Choose a plan when you want the full week, scheduling and publishing."
        source="pricing_final"
      />
    </PublicShell>
  );
}
