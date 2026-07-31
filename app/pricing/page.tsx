import type { Metadata } from "next";
import {
  MarketingFooter,
  MarketingHeader,
} from "@/components/marketing/site-chrome";
import { PricingPlans } from "@/components/marketing/pricing-plans";

export const metadata: Metadata = {
  title: "Pricing",
  description:
    "Choose BrandForge Starter or Growth and begin with a 3-day trial.",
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
            Two powerful plans, each with a 3-day trial. Add your payment
            details after setup; you will not be charged until the trial ends.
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
