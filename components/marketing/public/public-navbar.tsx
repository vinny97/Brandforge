"use client";

import Link from "next/link";
import { useState, type ComponentType } from "react";
import { ChevronDown, Menu, Store, X, Rocket } from "lucide-react";
import {
  SiFacebook,
  SiInstagram,
  SiTiktok,
  SiX,
  SiYoutube,
} from "react-icons/si";
import { FaLinkedin } from "react-icons/fa6";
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

type NavIcon = ComponentType<{ size?: number; color?: string; className?: string }>;

const solutionIcons: Record<
  string,
  { Icon: NavIcon; colour: string }
> = {
  "/instagram": { Icon: SiInstagram, colour: "#E1306C" },
  "/tiktok": { Icon: SiTiktok, colour: "#111111" },
  "/x": { Icon: SiX, colour: "#111111" },
  "/linkedin": { Icon: FaLinkedin, colour: "#0A66C2" },
  "/youtube": { Icon: SiYoutube, colour: "#FF0033" },
  "/facebook": { Icon: SiFacebook, colour: "#1877F2" },
  "/saas-marketing": { Icon: Rocket, colour: "#e85d3b" },
  "/small-business-marketing": { Icon: Store, colour: "#e85d3b" },
};

function SolutionIcon({ href }: { href: string }) {
  const meta = solutionIcons[href];
  if (!meta) return null;
  const { Icon, colour } = meta;
  return (
    <span
      className="grid size-7 shrink-0 place-items-center rounded-full"
      style={{ background: `${colour}14` }}
      aria-hidden="true"
    >
      <Icon size={14} color={colour} />
    </span>
  );
}

function NavDropdown({
  label,
  items,
  withIcons = false,
}: {
  label: string;
  items: readonly { href: string; label: string }[];
  withIcons?: boolean;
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
      <div className="invisible absolute left-1/2 top-full z-40 w-60 -translate-x-1/2 pt-3 opacity-0 transition group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100">
        <div className="rounded-2xl border border-[rgba(70,52,40,0.1)] bg-white/95 p-2 shadow-[0_20px_50px_rgba(90,50,30,0.12)] backdrop-blur">
          {withIcons && (
            <p className="px-3 pb-1 pt-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[#9a8d84]">
              Platforms
            </p>
          )}
          {items.map((item, index) => {
            const isFirstNonPlatform =
              withIcons &&
              index === platformLinks.length &&
              item.href.startsWith("/saas");
            return (
              <div key={item.href + item.label}>
                {isFirstNonPlatform && (
                  <p className="mt-1 border-t border-[rgba(70,52,40,0.08)] px-3 pb-1 pt-2 text-[10px] font-bold uppercase tracking-[0.14em] text-[#9a8d84]">
                    Audiences
                  </p>
                )}
                <Link
                  href={item.href}
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-[#4f463f] transition hover:bg-[#fbf4ec] hover:text-[#2a211c]"
                >
                  {withIcons ? <SolutionIcon href={item.href} /> : null}
                  {item.label}
                </Link>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function PublicNavbar({
  transparent = false,
}: {
  transparent?: boolean;
}) {
  const [open, setOpen] = useState(false);

  return (
    <header
      className={
        transparent
          ? "absolute inset-x-0 top-0 z-50 border-b border-transparent bg-transparent"
          : "sticky top-0 z-50 border-b border-[rgba(70,52,40,0.08)] bg-[rgba(251,247,241,0.82)] backdrop-blur-xl"
      }
    >
      <nav
        className="pub-shell flex min-h-[4.4rem] items-center justify-between gap-4"
        aria-label="Main navigation"
      >
        <BrandMark href="/" />

        <div className="hidden items-center gap-7 lg:flex">
          <NavDropdown label="Features" items={featureLinks} />
          <NavDropdown
            label="Solutions"
            withIcons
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
        <div
          className={
            transparent
              ? "border-t border-white/30 bg-white/90 backdrop-blur-xl lg:hidden"
              : "border-t border-[rgba(70,52,40,0.08)] bg-[#fbf7f1] lg:hidden"
          }
        >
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
                className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-[#3d342e]"
                onClick={() => setOpen(false)}
              >
                <SolutionIcon href={item.href} />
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
