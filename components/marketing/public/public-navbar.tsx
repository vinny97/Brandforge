"use client";

import Link from "next/link";
import { useEffect, useState, type ComponentType } from "react";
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
  primaryNavLinks,
  solutionLinks,
} from "@/lib/marketing/content/nav";
import {
  marketingEvents,
  trackMarketingEvent,
} from "@/lib/marketing/analytics";

type NavIcon = ComponentType<{
  size?: number;
  color?: string;
  className?: string;
}>;

const solutionIcons: Record<string, { Icon: NavIcon; colour: string }> = {
  "/instagram": { Icon: SiInstagram, colour: "#E1306C" },
  "/tiktok": { Icon: SiTiktok, colour: "#392A34" },
  "/x": { Icon: SiX, colour: "#392A34" },
  "/linkedin": { Icon: FaLinkedin, colour: "#0A66C2" },
  "/youtube": { Icon: SiYoutube, colour: "#FF0033" },
  "/facebook": { Icon: SiFacebook, colour: "#1877F2" },
  "/saas-marketing": { Icon: Rocket, colour: "#F36A4A" },
  "/small-business-marketing": { Icon: Store, colour: "#F36A4A" },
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
      <button type="button" className="pub-nav-link inline-flex items-center gap-1">
        {label}
        <ChevronDown
          size={14}
          className="transition group-hover:rotate-180"
          aria-hidden="true"
        />
      </button>
      <div className="invisible absolute left-1/2 top-full z-40 w-60 -translate-x-1/2 pt-3 opacity-0 transition group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100">
        <div className="rounded-2xl border border-[rgba(106,75,88,0.12)] bg-[rgba(255,252,248,0.95)] p-2 shadow-[0_20px_50px_rgba(89,55,70,0.12)] backdrop-blur">
          {withIcons && (
            <p className="px-3 pb-1 pt-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[#9a8790]">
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
                  <p className="mt-1 border-t border-[rgba(106,75,88,0.1)] px-3 pb-1 pt-2 text-[10px] font-bold uppercase tracking-[0.14em] text-[#9a8790]">
                    Audiences
                  </p>
                )}
                <Link
                  href={item.href}
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-[#392A34] transition hover:bg-[#fff1e8]"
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
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    if (!transparent) return;
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [transparent]);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const headerClass =
    transparent && !open
      ? scrolled
        ? "pub-nav-scrolled"
        : "pub-nav"
      : open && transparent
        ? "pub-nav-scrolled"
        : "pub-nav-solid";

  return (
    <header className={headerClass}>
      <nav
        className="pub-shell flex min-h-[3.9rem] items-center justify-between gap-3 sm:min-h-[4.4rem] sm:gap-4"
        aria-label="Main navigation"
      >
        <BrandMark href="/" />

        <div className="hidden items-center gap-7 lg:flex">
          {primaryNavLinks.map((item) => (
            <Link key={item.href} href={item.href} className="pub-nav-link">
              {item.label}
            </Link>
          ))}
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
          <Link href="/#built-for" className="pub-nav-link">
            Built for
          </Link>
          <Link href="/#examples" className="pub-nav-link">
            Examples
          </Link>
          <Link
            href="/pricing"
            className="pub-nav-link"
            onClick={() =>
              trackMarketingEvent(marketingEvents.pricingClick, {
                source: "nav",
              })
            }
          >
            Pricing
          </Link>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <Link
            href="/login"
            className="pub-nav-link hidden sm:inline-flex"
            onClick={() => trackMarketingEvent(marketingEvents.navLoginClick)}
          >
            Log in
          </Link>
          <Link
            href="/signup"
            className="pub-btn-primary !min-h-10 !px-3.5 !text-xs sm:!px-4 sm:!text-sm"
            onClick={() => trackMarketingEvent(marketingEvents.navTrialClick)}
          >
            <span className="sm:hidden">Start free</span>
            <span className="hidden sm:inline">Generate my first posts</span>
          </Link>

          <button
            type="button"
            className="grid size-11 shrink-0 place-items-center rounded-full border border-[rgba(106,75,88,0.14)] bg-[rgba(255,252,248,0.9)] text-[#392A34] lg:hidden"
            aria-expanded={open}
            aria-label={open ? "Close menu" : "Open menu"}
            onClick={() => setOpen((value) => !value)}
          >
            {open ? <X size={19} /> : <Menu size={19} />}
          </button>
        </div>
      </nav>

      {open && (
        <div className="max-h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain border-t border-[rgba(106,75,88,0.1)] bg-[rgba(255,248,243,0.98)] backdrop-blur-xl lg:hidden">
          <div className="pub-shell flex flex-col gap-1 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-3">
            {primaryNavLinks.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="flex min-h-11 items-center rounded-xl px-3 text-sm font-semibold text-[#392A34] active:bg-[#fff1e8]"
                onClick={() => setOpen(false)}
              >
                {item.label}
              </Link>
            ))}
            <p className="mt-2 px-3 pb-1 text-[11px] font-bold uppercase tracking-[0.14em] text-[#9a8790]">
              Features
            </p>
            <div className="grid grid-cols-1 gap-0.5 sm:grid-cols-2">
              {featureLinks.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="flex min-h-11 items-center rounded-xl px-3 text-sm font-semibold text-[#392A34] active:bg-[#fff1e8]"
                  onClick={() => setOpen(false)}
                >
                  {item.label}
                </Link>
              ))}
            </div>
            <p className="mt-2 px-3 pb-1 text-[11px] font-bold uppercase tracking-[0.14em] text-[#9a8790]">
              Solutions
            </p>
            <div className="grid grid-cols-2 gap-1">
              {solutionLinks.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="flex min-h-11 items-center gap-2 rounded-xl px-2.5 text-sm font-semibold text-[#392A34] active:bg-[#fff1e8]"
                  onClick={() => setOpen(false)}
                >
                  <SolutionIcon href={item.href} />
                  <span className="truncate">{item.label}</span>
                </Link>
              ))}
            </div>
            <Link
              href="/pricing"
              className="mt-1 flex min-h-11 items-center rounded-xl px-3 text-sm font-semibold text-[#392A34] active:bg-[#fff1e8]"
              onClick={() => setOpen(false)}
            >
              Pricing
            </Link>
            <div className="mt-3 grid grid-cols-1 gap-2 border-t border-[rgba(106,75,88,0.1)] pt-3 sm:grid-cols-2">
              <Link
                href="/login"
                className="pub-btn-ghost w-full"
                onClick={() => setOpen(false)}
              >
                Log in
              </Link>
              <Link
                href="/signup"
                className="pub-btn-primary w-full"
                onClick={() => setOpen(false)}
              >
                Generate my first posts
              </Link>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
