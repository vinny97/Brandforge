import type { Metadata } from "next";
import {
  MarketingFooter,
  MarketingHeader,
} from "@/components/marketing/site-chrome";
import { PricingPlans } from "@/components/marketing/pricing-plans";

export const metadata: Metadata = {
  title: "Pricing",
  description:
    "Start free, then choose BrandForge Starter or Growth when you need more content.",
};

export default function PricingPage() {
  return (
    <main className="bf-content-page">
      <MarketingHeader />
      <section className="bf-content-hero">
        <div className="marketing-shell">
          <p className="marketing-kicker">SIMPLE, FLEXIBLE PRICING</p>
          <h1>Content momentum, without the agency overhead.</h1>
          <p>
            Two powerful plans. Unlimited editing, scheduling and publishing.
            Save 20% and get a bonus month of credits when you pay annually.
          </p>
          <PricingPlans />
        </div>
      </section>
      <section className="bf-content-body">
        <div className="marketing-shell">
          <p className="bf-billing-note">
            Need extra capacity? Buy a one-time credit pack from your billing
            page — purchased credits never expire.
          </p>
        </div>
      </section>
      <MarketingFooter />
    </main>
  );
}
