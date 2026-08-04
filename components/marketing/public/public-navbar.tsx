"use client";

import Link from "next/link";
import { useState } from "react";
import { ChevronDown, Menu, X } from "lucide-react";
import { BrandMark } from "@/components/brandforge/brand-mark";
import {
  featureLinks,
  platformLinks,
  solutionLinks,
} from "@/lib/marketing/content/nav";
import {
  marketingEvents,
  trackMarketingEvent,
} from "@/lib/marketing/analytics";

function NavDropdown({
  label,
  items,
}: {
  label: string;
  items: readonly { href: string; label: string }[];
}) {
  return (
    <div className="group relative">
      <button
        type="button"
        className="inline-flex items-center gap-1 text-sm font-semibold text-[#5c524b] transition hover:text-[#2a211c]"
      >
        {label}
        <ChevronDown
          size={14}
          className="transition group-hover:rotate-180"
          aria-hidden="true"
        />
      </button>
      <div className="invisible absolute left-1/2 top-full z-40 w-56 -translate-x-1/2 pt-3 opacity-0 transition group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100">
        <div className="rounded-2xl border border-[rgba(70,52,40,0.1)] bg-white/95 p-2 shadow-[0_20px_50px_rgba(90,50,30,0.12)] backdrop-blur">
          {items.map((item) => (
            <Link
              key={item.href + item.label}
              href={item.href}
              className="block rounded-xl px-3 py-2.5 text-sm font-medium text-[#4f463f] transition hover:bg-[#fbf4ec] hover:text-[#2a211c]"
            >
              {item.label}
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}

export function PublicNavbar() {
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 border-b border-[rgba(70,52,40,0.08)] bg-[rgba(251,247,241,0.82)] backdrop-blur-xl">
      <nav
        className="pub-shell flex min-h-[4.4rem] items-center justify-between gap-4"
        aria-label="Main navigation"
      >
        <BrandMark href="/" />

        <div className="hidden items-center gap-7 lg:flex">
          <NavDropdown label="Features" items={featureLinks} />
          <NavDropdown
            label="Solutions"
            items={[
              ...platformLinks,
              { href: "/saas-marketing", label: "SaaS Marketing" },
              {
                href: "/small-business-marketing",
                label: "Small Business Marketing",
              },
            ]}
          />
          <Link
            href="/#built-for"
            className="text-sm font-semibold text-[#5c524b] transition hover:text-[#2a211c]"
          >
            Built for
          </Link>
          <Link
            href="/#examples"
            className="text-sm font-semibold text-[#5c524b] transition hover:text-[#2a211c]"
          >
            Examples
          </Link>
          <Link
            href="/pricing"
            className="text-sm font-semibold text-[#5c524b] transition hover:text-[#2a211c]"
            onClick={() =>
              trackMarketingEvent(marketingEvents.pricingClick, {
                source: "nav",
              })
            }
          >
            Pricing
          </Link>
        </div>

        <div className="hidden items-center gap-3 sm:flex">
          <Link
            href="/login"
            className="text-sm font-semibold text-[#5c524b] transition hover:text-[#2a211c]"
            onClick={() =>
              trackMarketingEvent(marketingEvents.navLoginClick)
            }
          >
            Log in
          </Link>
          <Link
            href="/signup"
            className="pub-btn-primary !min-h-10 !px-4 !text-sm"
            onClick={() =>
              trackMarketingEvent(marketingEvents.navTrialClick)
            }
          >
            Start Free Trial
          </Link>
        </div>

        <button
          type="button"
          className="grid size-10 place-items-center rounded-full border border-[rgba(70,52,40,0.1)] bg-white/80 text-[#2a211c] lg:hidden"
          aria-expanded={open}
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? <X size={18} /> : <Menu size={18} />}
        </button>
      </nav>

      {open && (
        <div className="border-t border-[rgba(70,52,40,0.08)] bg-[#fbf7f1] lg:hidden">
          <div className="pub-shell flex flex-col gap-1 py-4">
            <p className="px-2 pb-1 text-[11px] font-bold uppercase tracking-[0.14em] text-[#9a8d84]">
              Features
            </p>
            {featureLinks.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="rounded-xl px-3 py-2.5 text-sm font-semibold text-[#3d342e]"
                onClick={() => setOpen(false)}
              >
                {item.label}
              </Link>
            ))}
            <p className="mt-3 px-2 pb-1 text-[11px] font-bold uppercase tracking-[0.14em] text-[#9a8d84]">
              Solutions
            </p>
            {solutionLinks.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="rounded-xl px-3 py-2.5 text-sm font-semibold text-[#3d342e]"
                onClick={() => setOpen(false)}
              >
                {item.label}
              </Link>
            ))}
            <Link
              href="/pricing"
              className="rounded-xl px-3 py-2.5 text-sm font-semibold text-[#3d342e]"
              onClick={() => setOpen(false)}
            >
              Pricing
            </Link>
            <div className="mt-3 flex flex-col gap-2 border-t border-[rgba(70,52,40,0.08)] pt-3">
              <Link
                href="/login"
                className="pub-btn-ghost"
                onClick={() => setOpen(false)}
              >
                Log in
              </Link>
              <Link
                href="/signup"
                className="pub-btn-primary"
                onClick={() => setOpen(false)}
              >
                Start Free Trial
              </Link>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
