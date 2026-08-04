import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { solutions } from "@/lib/marketing/content/solutions";
import { platforms } from "@/lib/marketing/content/platforms";
import { PublicShell } from "@/components/marketing/public/public-shell";
import { FadeInSection } from "@/components/marketing/public/fade-in-section";
import { CtaSection } from "@/components/marketing/public/cta-section";

export const metadata: Metadata = {
  title: "Solutions",
  description:
    "BrandForge solutions for SaaS founders, small businesses, and every major social platform.",
  alternates: {
    canonical: "/solutions",
  },
};

export default function SolutionsIndexPage() {
  return (
    <PublicShell>
      <section className="pb-10 pt-14 sm:pt-20">
        <div className="pub-shell">
          <FadeInSection className="max-w-2xl">
            <span className="pub-badge">Solutions</span>
            <h1 className="pub-serif mt-5 text-[clamp(2.4rem,5vw,3.6rem)] text-[#2a211c]">
              Built for the way you{" "}
              <em className="italic text-[#e85d3b]">actually market</em>
            </h1>
            <p className="mt-4 text-lg leading-8 text-[#6f625a]">
              Whether you are shipping a SaaS product or running a local
              business, BrandForge keeps content moving while you build.
            </p>
          </FadeInSection>

          <div className="mt-12 grid gap-5 md:grid-cols-2">
            {solutions.map((solution) => (
              <FadeInSection key={solution.id}>
                <Link
                  href={solution.href}
                  className="pub-card group block p-6 sm:p-8"
                >
                  <span className="pub-badge">{solution.badge}</span>
                  <h2 className="mt-4 text-2xl font-semibold tracking-[-0.03em] text-[#2a211c]">
                    {solution.name}
                  </h2>
                  <p className="mt-2 text-sm leading-6 text-[#6f625a]">
                    {solution.heroBody}
                  </p>
                  <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-[#e85d3b]">
                    Explore
                    <ArrowRight
                      size={15}
                      className="transition group-hover:translate-x-0.5"
                    />
                  </span>
                </Link>
              </FadeInSection>
            ))}
          </div>

          <FadeInSection className="mt-16">
            <h2 className="pub-section-title text-center text-[clamp(1.8rem,3.5vw,2.5rem)]">
              By platform
            </h2>
            <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {platforms.map((platform) => (
                <Link
                  key={platform.id}
                  href={platform.href}
                  className="pub-card flex items-center justify-between px-5 py-4 text-sm font-semibold text-[#2a211c]"
                >
                  {platform.name}
                  <ArrowRight size={15} className="text-[#e85d3b]" />
                </Link>
              ))}
            </div>
          </FadeInSection>
        </div>
      </section>
      <CtaSection
        title="Ready to create content while you build?"
        body="Start with your website and get platform-ready posts shaped around your business."
        source="solutions_index"
      />
    </PublicShell>
  );
}
