import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

import { DocsHeader } from "@/components/docs/docs-header";
import { blogPosts } from "@/lib/marketing/content/blog";

export const metadata: Metadata = {
  title: "Blog",
  description:
    "Practical social content advice for busy independent businesses.",
  alternates: { canonical: "/blog" },
};

export default function BlogPage() {
  const [featured, ...rest] = blogPosts;
  return (
    <div className="min-h-screen bg-[#0b1220] text-[#f8f5ee]">
      <DocsHeader active="blog" />
      <main className="mx-auto max-w-[1180px] px-5 py-14 sm:px-8 sm:py-20">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#f3ba30]">
          The BrandForge blog
        </p>
        <div className="mt-5 grid gap-12 lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-end">
          <h1 className="max-w-3xl font-serif text-5xl leading-[0.98] tracking-[-0.055em] sm:text-6xl">
            Better content without the content team.
          </h1>
          <p className="max-w-md text-lg leading-8 text-white/65">
            Practical ideas for independent businesses that want to show up
            consistently, sound human and turn attention into action.
          </p>
        </div>

        <section className="mt-16 grid gap-8 border-y border-white/10 py-10 lg:grid-cols-[1.35fr_0.65fr]">
          <Link
            href={`/blog/${featured.slug}`}
            className="group rounded-2xl border border-white/10 bg-white/[0.045] p-7 transition hover:border-[#f3ba30]/60 hover:bg-white/[0.07] sm:p-9"
          >
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#f3ba30]">
              {featured.category}
            </p>
            <h2 className="mt-5 max-w-2xl font-serif text-4xl leading-[1.02] tracking-[-0.045em] text-white transition group-hover:text-[#f7dea0]">
              {featured.title}
            </h2>
            <p className="mt-5 max-w-2xl text-base leading-7 text-white/65">
              {featured.summary}
            </p>
            <div className="mt-8 flex items-center gap-3 text-sm text-white/50">
              <span>{featured.dateLabel}</span>
              <span className="size-1 rounded-full bg-white/30" />
              <span>{featured.readTime}</span>
              <ArrowUpRight className="ml-auto text-[#f3ba30]" size={18} />
            </div>
          </Link>
          <div className="rounded-2xl border border-[#f3ba30]/30 bg-[#f3ba30]/[0.08] p-7 sm:p-9">
            <p className="text-sm font-semibold text-[#f7dea0]">
              Made for busy business owners
            </p>
            <p className="mt-3 text-sm leading-7 text-white/70">
              No trends for the sake of it. Just useful thinking on planning,
              creative quality and making social content pull its weight.
            </p>
            <Link
              href="/signup"
              className="mt-8 inline-flex items-center gap-2 text-sm font-semibold text-white hover:text-[#f7dea0]"
            >
              Try a free BrandForge preview <ArrowUpRight size={16} />
            </Link>
          </div>
        </section>

        <section className="grid gap-5 pt-10 md:grid-cols-2">
          {rest.map((post) => (
            <Link
              key={post.slug}
              href={`/blog/${post.slug}`}
              className="group rounded-xl border border-white/10 p-6 transition hover:border-white/30 hover:bg-white/[0.035]"
            >
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#f3ba30]">
                {post.category}
              </p>
              <h2 className="mt-4 font-serif text-2xl leading-tight tracking-[-0.035em] text-white group-hover:text-[#f7dea0]">
                {post.title}
              </h2>
              <p className="mt-3 text-sm leading-6 text-white/60">
                {post.summary}
              </p>
              <p className="mt-6 text-xs text-white/45">
                {post.dateLabel} · {post.readTime}
              </p>
            </Link>
          ))}
        </section>
      </main>
    </div>
  );
}
