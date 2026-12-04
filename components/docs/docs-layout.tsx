import Link from "next/link";
import { ArrowUpRight, ChevronRight } from "lucide-react";

import { DocsHeader } from "@/components/docs/docs-header";
import { docGroups, type DocArticle } from "@/lib/docs/content";

function articleHref(slug: string) {
  return slug ? `/docs/${slug}` : "/docs";
}

export function DocsLayout({ article }: { article: DocArticle }) {
  return (
    <div className="min-h-screen bg-[#0b1220] text-[#e5e7eb]">
      <DocsHeader />
      <div className="mx-auto grid max-w-[1500px] lg:grid-cols-[15rem_minmax(0,48rem)_13rem] lg:gap-12 xl:grid-cols-[16rem_minmax(0,51rem)_15rem]">
        <aside className="hidden border-r border-white/10 px-6 py-12 lg:block">
          <nav className="sticky top-8 space-y-8" aria-label="Docs sections">
            {docGroups.map((group) => (
              <div key={group.id}>
                <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.16em] text-white/45">
                  {group.label}
                </p>
                <div className="space-y-1">
                  {group.links.map((link) => {
                    const isActive = link.slug === article.slug;
                    return (
                      <Link
                        key={link.slug || "overview"}
                        href={articleHref(link.slug)}
                        className={`block rounded-lg px-3 py-2 text-sm transition ${isActive ? "border-l-2 border-[#f3ba30] bg-white/[0.07] font-medium text-white" : "text-white/65 hover:bg-white/[0.04] hover:text-white"}`}
                      >
                        {link.label}
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </aside>
        <main className="min-w-0 px-5 py-14 sm:px-8 sm:py-20 lg:px-0">
          <div className="mb-10 flex items-center gap-2 overflow-x-auto whitespace-nowrap text-xs text-white/45 lg:hidden">
            <Link href="/docs" className="hover:text-white">
              Docs
            </Link>
            <ChevronRight size={13} />
            <span>{article.eyebrow}</span>
          </div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#f3ba30]">
            {article.eyebrow}
          </p>
          <h1 className="mt-5 max-w-3xl font-serif text-5xl leading-[0.98] tracking-[-0.055em] text-[#f8f5ee] sm:text-6xl">
            {article.title}
          </h1>
          <p className="mt-7 max-w-2xl text-lg leading-8 text-white/70 sm:text-xl">
            {article.description}
          </p>
          <div className="mt-14 space-y-14 border-t border-white/10 pt-14">
            {article.sections.map((section) => (
              <section
                key={section.id}
                id={section.id}
                className="scroll-mt-10"
              >
                <h2 className="font-serif text-3xl tracking-[-0.04em] text-[#f8f5ee] sm:text-4xl">
                  {section.title}
                </h2>
                <div className="mt-5 space-y-4 text-[1.02rem] leading-8 text-white/72">
                  {section.paragraphs.map((paragraph) => (
                    <p key={paragraph}>{paragraph}</p>
                  ))}
                </div>
                {section.bullets ? (
                  <ul className="mt-6 space-y-3 rounded-xl border border-white/10 bg-white/[0.035] p-5 text-[0.98rem] leading-7 text-white/75">
                    {section.bullets.map((bullet) => (
                      <li key={bullet} className="flex gap-3">
                        <span className="mt-2 size-1.5 shrink-0 rounded-full bg-[#f3ba30]" />
                        <span>{bullet}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
                {section.note ? (
                  <div className="mt-6 rounded-xl border border-[#f3ba30]/30 bg-[#f3ba30]/[0.08] p-5 text-[0.98rem] leading-7 text-[#f7e9bf]">
                    {section.note}
                  </div>
                ) : null}
              </section>
            ))}
          </div>
          <div className="mt-16 rounded-2xl border border-white/10 bg-white/[0.045] p-6 sm:p-8">
            <p className="text-sm font-semibold text-[#f3ba30]">
              Ready to make the first post?
            </p>
            <p className="mt-2 max-w-xl text-sm leading-6 text-white/65">
              Start with a free preview and see what BrandForge finds in your
              business before you commit to a plan.
            </p>
            <Link
              href="/signup"
              className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-white hover:text-[#f3ba30]"
            >
              Create a free preview <ArrowUpRight size={16} />
            </Link>
          </div>
        </main>
        <aside className="hidden px-5 py-20 xl:block">
          <nav
            className="sticky top-8 border-l border-white/10 pl-6"
            aria-label="On this page"
          >
            <p className="mb-4 text-[11px] font-bold uppercase tracking-[0.16em] text-white/45">
              On this page
            </p>
            <div className="space-y-3">
              {article.sections.map((section) => (
                <a
                  key={section.id}
                  href={`#${section.id}`}
                  className="block text-sm leading-5 text-white/60 transition hover:text-white"
                >
                  {section.title}
                </a>
              ))}
            </div>
          </nav>
        </aside>
      </div>
    </div>
  );
}
