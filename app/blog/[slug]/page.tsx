import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { notFound } from "next/navigation";

import { DocsHeader } from "@/components/docs/docs-header";
import { blogPosts, getBlogPost } from "@/lib/marketing/content/blog";

type BlogPostPageProps = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return blogPosts.map((post) => ({ slug: post.slug }));
}

export async function generateMetadata({
  params,
}: BlogPostPageProps): Promise<Metadata> {
  const { slug } = await params;
  const post = getBlogPost(slug);
  return post
    ? {
        title: post.title,
        description: post.summary,
        alternates: { canonical: `/blog/${post.slug}` },
      }
    : {};
}

export default async function BlogPostPage({ params }: BlogPostPageProps) {
  const { slug } = await params;
  const post = getBlogPost(slug);
  if (!post) notFound();

  return (
    <div className="min-h-screen bg-[#0b1220] text-[#f8f5ee]">
      <DocsHeader active="blog" />
      <main className="mx-auto max-w-3xl px-5 py-14 sm:px-8 sm:py-20">
        <Link
          href="/blog"
          className="inline-flex items-center gap-2 text-sm font-medium text-white/60 transition hover:text-white"
        >
          <ArrowLeft size={16} /> All articles
        </Link>
        <p className="mt-12 text-xs font-bold uppercase tracking-[0.2em] text-[#f3ba30]">
          {post.category}
        </p>
        <h1 className="mt-5 max-w-3xl font-serif text-5xl leading-[0.98] tracking-[-0.055em] sm:text-6xl">
          {post.title}
        </h1>
        <p className="mt-7 max-w-2xl text-lg leading-8 text-white/70 sm:text-xl">
          {post.summary}
        </p>
        <p className="mt-8 text-sm text-white/45">
          {post.dateLabel} · {post.readTime}
        </p>
        <div className="mt-14 space-y-12 border-t border-white/10 pt-14">
          {post.sections.map((section) => (
            <section key={section.heading}>
              <h2 className="font-serif text-3xl tracking-[-0.04em] text-white sm:text-4xl">
                {section.heading}
              </h2>
              <div className="mt-5 space-y-4 text-[1.03rem] leading-8 text-white/72">
                {section.paragraphs.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
              </div>
            </section>
          ))}
        </div>
        <div className="mt-16 rounded-2xl border border-white/10 bg-white/[0.045] p-7 sm:p-8">
          <p className="text-sm font-semibold text-[#f3ba30]">
            Put the idea into practice
          </p>
          <p className="mt-2 text-sm leading-6 text-white/65">
            See what BrandForge can make from the real details of your business.
          </p>
          <Link
            href="/signup"
            className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-white hover:text-[#f3ba30]"
          >
            Create a free preview <ArrowUpRight size={16} />
          </Link>
        </div>
      </main>
    </div>
  );
}
