import type { Metadata } from "next";
import { PricingPlans } from "@/components/marketing/pricing-plans";
import { PublicShell } from "@/components/marketing/public/public-shell";
import { CtaSection } from "@/components/marketing/public/cta-section";
import { FadeInSection } from "@/components/marketing/public/fade-in-section";

export const metadata: Metadata = {
  title: "Pricing",
  description:
    "Choose BrandForge Starter or Growth and begin with a free trial. Simple plans for founders and small businesses.",
  alternates: {
    canonical: "/pricing",
  },
};

export default function PricingPage() {
  return (
    <PublicShell>
      <section className="relative overflow-hidden pb-10 pt-14 sm:pt-20">
        <div className="pub-hero-scene opacity-50" aria-hidden="true" />
        <div className="pub-shell relative z-10">
          <FadeInSection className="mx-auto max-w-2xl text-center">
            <span className="pub-badge">Pricing</span>
            <h1 className="pub-serif mt-5 text-[clamp(2.4rem,5vw,3.6rem)] text-[#2a211c]">
              Simple pricing for{" "}
              <em className="italic text-[#e85d3b]">smarter publishing</em>
            </h1>
            <p className="mt-4 text-base leading-7 text-[#6f625a] sm:text-lg">
              Two powerful plans. Start free, then choose the workspace that
              matches how much content you need to ship.
            </p>
          </FadeInSection>
          <div className="mt-10 flex flex-col items-center">
            <PricingPlans />
          </div>
          <p className="mx-auto mt-8 max-w-xl text-center text-sm text-[#8a7f76]">
            Need extra capacity? Buy a one-time credit pack from your billing
            page — purchased credits never expire.
          </p>
        </div>
      </section>
      <CtaSection
        title="Start with your website. Leave with your first week of content."
        body="Enter your domain and see how BrandForge turns your business into ready-to-review posts."
        source="pricing_final"
      />
    </PublicShell>
  );
}
