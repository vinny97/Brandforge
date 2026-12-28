"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle2, Image as ImageIcon, Lightbulb, Sparkles } from "lucide-react";
import { BentoCard, BentoGrid } from "@/components/ui/magic/bento-grid";
import { BlurFade } from "@/components/ui/magic/blur-fade";
import { TextAnimate } from "@/components/ui/magic/text-animate";
import { TypingAnimation } from "@/components/ui/magic/typing-animation";

/**
 * Phase 3 — Business Understanding.
 * Presents confirmed business facts separately from BrandForge's AI strategy
 * recommendations using Magic UI Bento Grid, Blur Fade, Text Animate, and Typing Animation.
 */
export function BrandIntelligenceReveal({
  brandId,
  runId,
  returnTo,
  businessName,
  offerings,
  websiteAssetCount,
  hasInstagram,
  visualStyle,
}: {
  brandId: string;
  runId?: string;
  returnTo?: string;
  businessName: string;
  offerings: string[];
  websiteAssetCount: number;
  hasInstagram: boolean;
  visualStyle?: string | null;
}) {
  const topOfferings = offerings.slice(0, 5);
  const query = new URLSearchParams({ brandId, step: "photos" });
  if (runId) query.set("runId", runId);
  if (returnTo) query.set("returnTo", returnTo);

  const strategySummary = `We'll combine ${
    visualStyle ? `${visualStyle.toLowerCase()} direction, ` : ""
  }your real visuals, commercial goal, and audience into a focused strategy brief before creating your first posts.${
    hasInstagram
      ? " We also detected your public Instagram profile for high-level style and topic cues."
      : ""
  }`;

  return (
    <div className="mx-auto w-full max-w-5xl">
      <div className="text-center">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#EA5837]">
          Phase 3 · Business understanding
        </p>
        <div className="mt-1.5">
          <TextAnimate
            as="h1"
            className="font-serif text-[clamp(1.85rem,3.4vw,2.6rem)] font-normal leading-[1.08] tracking-[-0.02em] text-[#18181B]"
          >
            {`We’re already building ${businessName}’s marketing brain`}
          </TextAnimate>
        </div>
        <p className="mx-auto mt-2 max-w-xl text-[14.5px] leading-6 text-[#52525B]">
          Here&apos;s what we verified from your website versus what BrandForge recommends next.
        </p>
      </div>

      <BentoGrid className="mt-6">
        {/* Extracted Fact 1: Offerings */}
        <BlurFade delay={0.05} className="md:col-span-5">
          <BentoCard
            className="h-full"
            title={topOfferings.length ? "What you offer" : "Your business profile"}
            icon={<CheckCircle2 size={16} />}
            badge={
              <span className="rounded-full bg-[#DCFCE7] px-2 py-0.5 text-[10px] font-semibold text-[#15803D]">
                Verified fact
              </span>
            }
          >
            {topOfferings.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {topOfferings.map((item) => (
                  <span
                    key={item}
                    className="rounded-full border border-[#18181B]/[0.09] bg-[#FAF9F7] px-2.5 py-1 text-xs font-medium text-[#18181B]"
                  >
                    {item}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-sm leading-5 text-[#52525B]">
                Your confirmed business details are now the foundation for every post.
              </p>
            )}
          </BentoCard>
        </BlurFade>

        {/* Extracted Fact 2: Visual starting point */}
        <BlurFade delay={0.11} className="md:col-span-3">
          <BentoCard
            className="h-full"
            title="Visual library"
            icon={<ImageIcon size={16} />}
            badge={
              <span className="rounded-full bg-[#DCFCE7] px-2 py-0.5 text-[10px] font-semibold text-[#15803D]">
                Verified fact
              </span>
            }
          >
            <p className="font-serif text-3xl leading-none text-[#18181B] tabular-nums">
              {websiteAssetCount}
            </p>
            <p className="mt-1.5 text-xs leading-5 text-[#52525B]">
              {websiteAssetCount > 0
                ? `Website visual${websiteAssetCount === 1 ? "" : "s"} ready to review alongside any photos you upload.`
                : "Add your best photos next so every post feels authentically yours."}
            </p>
          </BentoCard>
        </BlurFade>

        {/* AI Recommendation: First content angle */}
        <BlurFade delay={0.17} className="md:col-span-4">
          <BentoCard
            className="h-full"
            title="First content angle"
            icon={<Lightbulb size={16} />}
            badge={
              <span className="rounded-full bg-[#FFF3EF] px-2 py-0.5 text-[10px] font-semibold text-[#EA5837]">
                AI recommendation
              </span>
            }
          >
            <p className="text-sm leading-5 text-[#52525B]">
              {topOfferings.length
                ? `Lead with ${topOfferings[0]} to give new customers an immediate, concrete reason to choose ${businessName}.`
                : "Make the core value of your business unmistakable before asking anyone to buy."}
            </p>
          </BentoCard>
        </BlurFade>

        {/* Full-width Strategy + Existing CTA */}
        <BlurFade delay={0.22} className="md:col-span-12">
          <div className="flex flex-col gap-4 rounded-2xl border border-[#18181B]/[0.08] bg-[#F3F1EC] p-5 md:flex-row md:items-center md:justify-between">
            <div className="max-w-2xl">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#18181B]">
                <Sparkles size={13} className="text-[#EA5837]" aria-hidden="true" />
                What happens next
              </p>
              <TypingAnimation
                text={strategySummary}
                speedMs={12}
                className="mt-1 text-sm leading-6 text-[#52525B]"
              />
            </div>
            <Link
              href={`/app/onboarding?${query.toString()}`}
              className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#18181B] px-6 text-sm font-semibold text-white transition hover:bg-black"
            >
              Choose my best visuals <ArrowRight size={17} />
            </Link>
          </div>
        </BlurFade>
      </BentoGrid>
    </div>
  );
}
