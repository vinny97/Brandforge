import type { Metadata } from "next";
import { Check } from "lucide-react";
import {
  MarketingFooter,
  MarketingHeader,
  TrialCta,
} from "@/components/marketing/site-chrome";
import { getBillingPresentation } from "@/lib/billing/stripe";

export const metadata: Metadata = {
  title: "Pricing",
  description:
    "Start BrandForge free for seven days. A card is required and you can cancel at any time.",
};

const coreFeatures = [
  "Seven days free",
  "Instagram and TikTok content",
  "Branded creative and captions",
  "Content calendar and scheduling",
  "Approval mode and autopilot",
  "Cancel at any time",
] as const;

const teamFeatures = [
  "Everything in the core plan",
  "Multiple brands and workspaces",
  "Team approvals",
  "Shared asset library",
  "Priority support",
] as const;

export default function PricingPage() {
  const billing = getBillingPresentation();
  return (
    <main className="bf-content-page">
      <MarketingHeader />
      <section className="bf-content-hero">
        <div className="marketing-shell">
          <p className="marketing-kicker">SIMPLE, CLEAR PRICING</p>
          <h1>Try the complete workflow for seven days.</h1>
          <p>
            A payment card is required when you start. Your selected paid plan
            begins automatically after the trial unless you cancel.
          </p>
        </div>
      </section>
      <section className="bf-content-body">
        <div className="marketing-shell bf-pricing-grid">
          <article className="bf-price-card bf-price-card-featured">
            <span className="bf-price-label">START HERE</span>
            <h2>{billing.planName}</h2>
            <p className="mt-2 text-xl font-semibold text-white">
              {billing.priceDisplay}
            </p>
            <p>
              For independent businesses that want a reliable week of social
              content without hiring a content team.
            </p>
            <ul>
              {coreFeatures.map((feature) => (
                <li key={feature}>
                  <Check size={16} aria-hidden="true" />
                  {feature}
                </li>
              ))}
            </ul>
            <TrialCta>Start 7 days free</TrialCta>
          </article>
          <article className="bf-price-card">
            <span className="bf-price-label">GROWING TEAMS</span>
            <h2>BrandForge Teams</h2>
            <p>
              For teams managing more than one brand, location or approval
              workflow. Join the early access list from your account.
            </p>
            <ul>
              {teamFeatures.map((feature) => (
                <li key={feature}>
                  <Check size={16} aria-hidden="true" />
                  {feature}
                </li>
              ))}
            </ul>
          </article>
        </div>
        <div className="marketing-shell">
          <p className="bf-billing-note">
            Your exact monthly price and renewal date must be shown before you
            confirm the trial. If you cancel before the seven-day trial ends,
            you will not be charged for the next plan.
          </p>
        </div>
      </section>
      <MarketingFooter />
    </main>
  );
}
