import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { BrandMark } from "@/components/brandforge/brand-mark";

export function TrialCta({
  children = "Generate my first posts",
  compact = false,
}: {
  children?: React.ReactNode;
  compact?: boolean;
}) {
  return (
    <Link
      href="/signup"
      className={`bf-primary-cta${compact ? " bf-primary-cta-compact" : ""}`}
    >
      {children}
      <ArrowRight aria-hidden="true" size={18} />
    </Link>
  );
}

export function MarketingHeader() {
  return (
    <header className="bf-nav-wrap">
      <nav className="marketing-shell bf-nav" aria-label="Main navigation">
        <BrandMark />
        <div className="bf-nav-links">
          <Link href="/how-it-works">How it works</Link>
          <Link href="/website-intelligence">Website Intelligence</Link>
          <Link href="/pricing">Pricing</Link>
          <Link href="/blog">Blog</Link>
        </div>
        <div className="bf-nav-actions">
          <Link className="bf-sign-in" href="/login">
            Sign in
          </Link>
          <TrialCta compact />
        </div>
      </nav>
    </header>
  );
}

export function MarketingFooter() {
  return (
    <footer className="bf-footer">
      <div className="marketing-shell bf-footer-main">
        <div className="bf-footer-brand">
          <BrandMark />
          <p>
            Free website preview to start. Simple Starter and Growth plans to
            schedule and publish.
          </p>
        </div>
        <div className="bf-footer-links">
          <div>
            <strong>Product</strong>
            <Link href="/how-it-works">How it works</Link>
            <Link href="/website-intelligence">Website Intelligence</Link>
            <Link href="/creative-intelligence">Creative Intelligence</Link>
            <Link href="/autopilot">Autopilot</Link>
            <Link href="/scheduling">Scheduling</Link>
            <Link href="/pricing">Pricing</Link>
          </div>
          <div>
            <strong>Company</strong>
            <Link href="/blog">Blog</Link>
            <Link href="/privacy">Privacy</Link>
            <Link href="/terms">Terms</Link>
          </div>
          <div>
            <strong>Account</strong>
            <Link href="/signup">Generate my first posts</Link>
            <Link href="/login">Sign in</Link>
          </div>
        </div>
      </div>
      <div className="marketing-shell bf-footer-bottom">
        <span>© {new Date().getFullYear()} BrandForge</span>
        <span>
          Plans content for Instagram, TikTok, LinkedIn, X, YouTube and
          Facebook. Direct publishing is live first on Instagram and TikTok.
        </span>
      </div>
    </footer>
  );
}
