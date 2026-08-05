import type { Metadata } from "next";
import Link from "next/link";
import { PublicShell } from "@/components/marketing/public/public-shell";
import { FadeInSection } from "@/components/marketing/public/fade-in-section";
import { CtaSection } from "@/components/marketing/public/cta-section";

export const metadata: Metadata = {
  title: "Blog",
  description:
    "Practical social content advice for busy independent businesses.",
};

const articles = [
  {
    category: "Content strategy",
    title: "What to post when your business feels too ordinary",
    summary:
      "The everyday details customers care about, and how to turn them into useful social posts without forcing a trend.",
    readTime: "5 minute read",
    status: "Coming soon",
  },
  {
    category: "Brand voice",
    title: "How to make AI captions sound like your business",
    summary:
      "A practical guide to giving AI the context, constraints and examples it needs to write in a voice customers recognise.",
    readTime: "7 minute read",
    status: "Coming soon",
  },
  {
    category: "Consistency",
    title: "A realistic weekly content rhythm for a small team",
    summary:
      "How to stay visible on Instagram and TikTok without turning content into another full-time role.",
    readTime: "6 minute read",
    status: "Coming soon",
  },
  {
    category: "Creative",
    title: "Why quieter social posts often feel more premium",
    summary:
      "What visual restraint communicates, why generic AI posts feel crowded, and how to build a more confident feed.",
    readTime: "4 minute read",
    status: "Coming soon",
  },
  {
    category: "Instagram",
    title: "The difference between likes, saves and clicks",
    summary:
      "A simple way to read post performance and decide what kind of content your business should make next.",
    readTime: "5 minute read",
    status: "Coming soon",
  },
  {
    category: "TikTok",
    title: "Seven simple TikTok formats for local businesses",
    summary:
      "Repeatable short-form formats that do not require dancing, expensive equipment or a full-time creator.",
    readTime: "8 minute read",
    status: "Coming soon",
  },
] as const;

export default function BlogPage() {
  return (
    <PublicShell>
      <section className="relative overflow-hidden bg-gradient-to-b from-[#FFF1E8] via-[#FCE7DA] to-[#FFF8F3] pb-12 pt-14 sm:pt-20">
        <div className="pub-shell relative z-10 max-w-3xl">
          <span className="pub-badge">The BrandForge blog</span>
          <h1 className="pub-serif mt-5 text-[clamp(2.4rem,5.2vw,3.8rem)] text-[#392A34]">
            Better content without the content team.
          </h1>
          <p className="mt-5 max-w-2xl text-lg leading-8 text-[#74606A]">
            Practical ideas for independent businesses that want to look
            consistent, sound human and spend less time planning social media.
          </p>
        </div>
      </section>

      <section className="pub-band pub-band-cream">
        <div className="pub-shell grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {articles.map((article) => (
            <FadeInSection key={article.title} className="pub-card p-6">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#F36A4A]">
                {article.category}
              </p>
              <h2 className="mt-3 text-xl font-semibold tracking-[-0.03em] text-[#392A34]">
                {article.title}
              </h2>
              <p className="mt-2 text-sm leading-6 text-[#74606A]">
                {article.summary}
              </p>
              <div className="mt-5 flex items-center justify-between text-xs font-medium text-[#9a8790]">
                <span>{article.readTime}</span>
                <span>{article.status}</span>
              </div>
            </FadeInSection>
          ))}
        </div>
        <p className="pub-shell mt-8 text-center text-sm text-[#74606A]">
          Full articles are being published next. Meanwhile,{" "}
          <Link href="/how-it-works" className="font-semibold text-[#F36A4A]">
            see how BrandForge works
          </Link>{" "}
          or{" "}
          <Link href="/signup" className="font-semibold text-[#F36A4A]">
            generate your first posts
          </Link>
          .
        </p>
      </section>

      <CtaSection
        title="Turn the advice into a week of posts."
        body="Enter your website for a free preview. Choose a plan when you want scheduling and publishing."
        source="blog_final"
      />
    </PublicShell>
  );
}
