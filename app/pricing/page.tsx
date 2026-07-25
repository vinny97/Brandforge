import type { Metadata } from "next";
import Link from "next/link";
import { Check } from "lucide-react";
import {
  MarketingFooter,
  MarketingHeader,
} from "@/components/marketing/site-chrome";
import { PLAN_CONFIG } from "@/lib/billing/plans";

export const metadata: Metadata = {
  title: "Pricing",
  description:
    "Start free, then choose BrandForge Starter or Growth when you need more content.",
};

const features = {
  FREE: ["10 credits each month", "1 brand", "Basic scheduling", "1 user"],
  STARTER: [
    "100 credits each month",
    "Images, carousels and captions",
    "Brand Brain and content calendar",
    "Scheduling and publishing",
    "Up to 5 social accounts",
  ],
  GROWTH: [
    "300 credits each month",
    "Up to 3 brands and 3 users",
    "Automatic content plans and campaigns",
    "Video, approvals and analytics",
    "Up to 15 social accounts",
  ],
} as const;

export default function PricingPage() {
  return (
    <main className="bf-content-page">
      <MarketingHeader />
      <section className="bf-content-hero">
        <div className="marketing-shell">
          <p className="marketing-kicker">SIMPLE, FLEXIBLE PRICING</p>
          <h1>Start creating for free. Upgrade when you are ready.</h1>
          <p>
            Credits are used only when BrandForge creates new AI content.
            Editing, scheduling and publishing are free.
          </p>
        </div>
      </section>
      <section className="bf-content-body">
        <div className="marketing-shell grid gap-5 lg:grid-cols-3">
          {(["FREE", "STARTER", "GROWTH"] as const).map((plan) => {
            const config = PLAN_CONFIG[plan];
            return (
              <article
                key={plan}
                className={`bf-price-card ${plan === "GROWTH" ? "bf-price-card-featured" : ""}`}
              >
                <span className="bf-price-label">
                  {plan === "GROWTH"
                    ? "MOST POPULAR"
                    : plan === "FREE"
                      ? "START FREE"
                      : "FOR INDEPENDENTS"}
                </span>
                <h2>{config.name}</h2>
                <p className="mt-2 text-xl font-semibold">
                  {config.priceDisplay}
                </p>
                <p>{config.description}</p>
                <ul>
                  {features[plan].map((feature) => (
                    <li key={feature}>
                      <Check size={16} aria-hidden="true" />
                      {feature}
                    </li>
                  ))}
                </ul>
                <Link
                  href={`/signup?plan=${plan}`}
                  className="mt-5 inline-flex rounded-full bg-[#201f29] px-5 py-3 text-sm font-semibold text-white"
                >
                  {plan === "FREE" ? "Start free" : `Choose ${config.name}`}
                </Link>
              </article>
            );
          })}
        </div>
        <div className="marketing-shell">
          <p className="bf-billing-note">
            Need extra capacity without changing plans? Buy a one-time credit
            pack from your billing page. Purchased credits never expire.
          </p>
        </div>
      </section>
      <MarketingFooter />
    </main>
  );
}
