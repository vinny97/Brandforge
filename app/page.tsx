import Link from "next/link";
import { ArrowRight, Check, Sparkles } from "lucide-react";
import { BrandMark } from "@/components/brandforge/brand-mark";
import { productConfig } from "@/lib/config/product";

export default function Home() {
  return (
    <main className="min-h-screen overflow-hidden bg-[#f6f5f0] text-[#171716]">
      <nav className="page-shell flex h-20 items-center justify-between">
        <BrandMark />
        <div className="flex items-center gap-2">
          <Link
            className="rounded-full px-4 py-2 text-sm font-semibold hover:bg-white"
            href="/login"
          >
            Sign in
          </Link>
          <Link
            className="rounded-full bg-[#171716] px-5 py-2.5 text-sm font-semibold text-white"
            href="/signup"
          >
            Get started
          </Link>
        </div>
      </nav>
      <section className="page-shell grid min-h-[calc(100vh-80px)] items-center gap-14 py-16 lg:grid-cols-[1.05fr_.95fr]">
        <div>
          <p className="eyebrow mb-6">{productConfig.tagline}</p>
          <h1 className="display max-w-3xl text-[clamp(4rem,8vw,7.8rem)] font-semibold">
            Brief it.
            <br />
            <span className="text-[#ff5c35]">Brand it.</span>
            <br />
            Done.
          </h1>
          <p className="mt-8 max-w-xl text-lg leading-8 text-[#5f5c55]">
            BrandForge learns your business, voice and visual identity—then
            turns a simple marketing objective into polished, on-brand creative.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-3">
            <Link
              href="/signup"
              className="inline-flex h-13 items-center gap-2 rounded-full bg-[#ff5c35] px-7 font-semibold text-white"
            >
              Hire your creative employee <ArrowRight size={18} />
            </Link>
            <span className="text-sm text-[#77736b]">
              Start with one focused brief.
            </span>
          </div>
          <div className="mt-10 flex flex-wrap gap-x-6 gap-y-3 text-sm font-medium text-[#494741]">
            {[
              "Learns your brand",
              "Writes the copy",
              "Builds the creative",
            ].map((item) => (
              <span key={item} className="inline-flex items-center gap-2">
                <Check size={16} className="text-[#ff5c35]" />
                {item}
              </span>
            ))}
          </div>
        </div>
        <div className="surface-grid relative mx-auto aspect-square w-full max-w-[570px] rounded-[36px] border border-[#dedbd2] bg-[#eeece4] p-6 shadow-[0_40px_100px_rgba(31,29,24,.12)]">
          <div className="absolute -right-7 top-8 rotate-3 rounded-full bg-[#171716] px-5 py-3 text-sm font-semibold text-white shadow-xl">
            <Sparkles className="mr-2 inline" size={16} />
            Built from your brief
          </div>
          <div className="flex h-full flex-col overflow-hidden rounded-[28px] bg-[#6f4e37] text-white">
            <div className="h-[48%] bg-[radial-gradient(circle_at_70%_45%,#f3d0a5_0,transparent_26%),linear-gradient(135deg,#c45a2d,#6f4e37)]" />
            <div className="flex flex-1 flex-col p-9">
              <span className="text-sm font-bold tracking-[.18em]">
                CANAL STREET COFFEE
              </span>
              <h2 className="mt-5 text-[clamp(2.2rem,4.5vw,4rem)] font-semibold leading-[.92] tracking-[-.06em]">
                Your 3pm reset, poured.
              </h2>
              <p className="mt-5 text-base text-white/75">
                Good coffee. No long meeting required.
              </p>
              <span className="mt-auto w-fit rounded-full bg-[#f8e4c8] px-5 py-2.5 text-sm font-bold text-[#4a2d20]">
                Drop in today
              </span>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
