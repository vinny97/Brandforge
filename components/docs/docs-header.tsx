import Image from "next/image";
import Link from "next/link";

type DocsHeaderProps = { active?: "docs" | "blog" };

export function DocsHeader({ active = "docs" }: DocsHeaderProps) {
  return (
    <header className="border-b border-white/10 bg-[#0b1220] text-[#f6f2ea]">
      <div className="mx-auto flex h-20 max-w-[1500px] items-center gap-4 px-5 sm:px-8">
        <div className="flex shrink-0 items-center gap-2.5">
          <Link
            href="/"
            className="flex shrink-0 items-center gap-2.5"
            aria-label="BrandForge home"
          >
            <Image
              src="/brand/brandforge-app-icon-64.webp"
              alt=""
              width={34}
              height={34}
              className="rounded-[10px]"
            />
            <span className="text-lg font-semibold tracking-[-0.04em]">
              BrandForge
            </span>
          </Link>
          <Link
            href="/docs"
            className="rounded-md bg-white/10 px-2 py-1 text-xs font-semibold text-white/85 transition hover:bg-white/20 hover:text-white"
          >
            Docs
          </Link>
        </div>
        <nav
          className="hidden items-center gap-1 text-sm sm:flex"
          aria-label="Documentation navigation"
        >
          <Link
            href="/docs"
            className={`rounded-lg px-3 py-2 transition ${active === "docs" ? "bg-white/10 text-white" : "text-white/65 hover:text-white"}`}
          >
            Documentation
          </Link>
          <Link
            href="/blog"
            className={`rounded-lg px-3 py-2 transition ${active === "blog" ? "bg-white/10 text-white" : "text-white/65 hover:text-white"}`}
          >
            Blog
          </Link>
        </nav>
        <div className="ml-auto flex items-center gap-3">
          <Link
            href="/pricing"
            className="hidden text-sm font-medium text-white/70 transition hover:text-white sm:block"
          >
            Pricing
          </Link>
          <Link
            href="/signup"
            className="rounded-lg bg-[#f5efe6] px-3.5 py-2 text-sm font-semibold text-[#111827] transition hover:bg-white"
          >
            Try BrandForge
          </Link>
        </div>
      </div>
    </header>
  );
}
