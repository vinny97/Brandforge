"use client";

import Link from "next/link";
import { Check, Sparkles } from "lucide-react";
import { useState } from "react";
import {
  annualPricePence,
  creditsForPlan,
  PLAN_CONFIG,
  type BillingInterval,
} from "@/lib/billing/plans";

const planFeatures = {
  STARTER: [
    "1 brand workspace",
    "100 AI credits every month",
    "5 connected social channels",
    "Brand context and content calendar",
    "Create, edit, schedule and publish",
    "Instagram and TikTok publishing",
    "No BrandForge watermark",
  ],
  GROWTH: [
    "3 brand workspaces and 3 teammates",
    "300 AI credits every month",
    "15 connected social channels",
    "Everything in Starter",
    "Video creation and publishing",
    "Campaigns, Autopilot and approvals",
    "Performance analytics and priority generation",
  ],
} as const;

function pounds(pence: number) {
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
  }).format(pence / 100);
}

export function PricingPlans() {
  const [interval, setInterval] = useState<BillingInterval>("ANNUAL");

  return (
    <>
      <div className="mx-auto mt-8 inline-flex rounded-full border border-[#dedbd1] bg-white p-1 shadow-[0_10px_30px_rgba(24,24,22,.07)]">
        {(["MONTHLY", "ANNUAL"] as const).map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => setInterval(value)}
            className={`rounded-full px-5 py-2.5 text-sm font-bold transition ${
              interval === value
                ? "bg-[#181816] text-white shadow-sm"
                : "text-[#716e66] hover:text-[#181816]"
            }`}
          >
            {value === "MONTHLY" ? "Pay monthly" : "Pay annually"}
            {value === "ANNUAL" && (
              <span className="ml-2 rounded-full bg-[#dff8eb] px-2 py-0.5 text-[11px] text-[#16734b]">
                Save 20%
              </span>
            )}
          </button>
        ))}
      </div>

      <div className="mx-auto mt-8 grid max-w-5xl gap-5 lg:grid-cols-2">
        {(["STARTER", "GROWTH"] as const).map((plan) => {
          const config = PLAN_CONFIG[plan];
          const annual = annualPricePence(plan);
          const isAnnual = interval === "ANNUAL";
          const credits = creditsForPlan(plan, interval);
          const bonusCredits = config.monthlyCredits;
          const isGrowth = plan === "GROWTH";

          return (
            <article
              key={plan}
              className={`relative overflow-hidden rounded-[26px] border p-6 shadow-[0_16px_36px_rgba(24,24,22,.09)] sm:p-7 ${
                isGrowth
                  ? "border-[#181816] bg-[#181816] text-white"
                  : "border-[#dedbd1] bg-white text-[#181816]"
              }`}
            >
              {isGrowth && (
                <div className="absolute right-0 top-0 rounded-bl-2xl bg-[#ffb49f] px-4 py-2 text-xs font-extrabold tracking-wide text-[#7d2d1a]">
                  MOST POPULAR
                </div>
              )}
              <div className="flex items-center gap-2">
                {isGrowth && <Sparkles size={18} className="text-[#ffb49f]" />}
                <p
                  className={`text-xs font-extrabold tracking-[.16em] ${isGrowth ? "text-[#ffb49f]" : "text-[#c24a2d]"}`}
                >
                  {isGrowth ? "FOR GROWING TEAMS" : "FOR FOCUSED CREATORS"}
                </p>
              </div>
              <h2 className="mt-3 text-2xl font-semibold tracking-tight">
                {config.name}
              </h2>
              <p
                className={`mt-2 max-w-md text-sm leading-6 ${isGrowth ? "text-white/70" : "text-[#716e66]"}`}
              >
                {config.description}
              </p>

              <div className="mt-5 flex items-end gap-2">
                <span className="text-4xl font-semibold tracking-[-.06em]">
                  {isAnnual
                    ? pounds(annual / 12)
                    : pounds(config.monthlyPricePence)}
                </span>
                <span
                  className={`mb-1.5 text-sm ${isGrowth ? "text-white/65" : "text-[#716e66]"}`}
                >
                  / month
                </span>
              </div>
              {isAnnual ? (
                <p
                  className={`mt-1.5 text-xs ${isGrowth ? "text-[#ffb49f]" : "text-[#c24a2d]"}`}
                >
                  {pounds(annual)} billed yearly — save{" "}
                  {pounds(config.monthlyPricePence * 12 - annual)}
                </p>
              ) : (
                <p
                  className={`mt-1.5 text-xs ${isGrowth ? "text-white/60" : "text-[#827d74]"}`}
                >
                  Switch to annual to save 20% and receive bonus credits.
                </p>
              )}

              <div
                className={`mt-5 rounded-xl border px-4 py-3 ${isGrowth ? "border-white/15 bg-white/10" : "border-[#e4e1d9] bg-[#faf9f5]"}`}
              >
                <p
                  className={`text-sm font-bold ${isGrowth ? "text-white" : "text-[#181816]"}`}
                >
                  {credits.toLocaleString()} AI credits{" "}
                  {isAnnual ? "per year" : "per month"}
                </p>
                {isAnnual && (
                  <p
                    className={`mt-1 text-xs ${isGrowth ? "text-white/65" : "text-[#716e66]"}`}
                  >
                    Includes {bonusCredits} bonus credits — the equivalent of an
                    extra month free.
                  </p>
                )}
              </div>

              <ul className="mt-5 grid gap-x-4 gap-y-2 sm:grid-cols-2">
                {planFeatures[plan].map((feature) => (
                  <li
                    key={feature}
                    className={`flex gap-2 text-xs leading-5 ${isGrowth ? "text-white/85" : "text-[#514f49]"}`}
                  >
                    <Check
                      size={15}
                      className={isGrowth ? "text-[#ffb49f]" : "text-[#ff5c35]"}
                      aria-hidden="true"
                    />
                    {feature}
                  </li>
                ))}
              </ul>
              <Link
                href={`/signup?plan=${plan}&billing=${interval.toLowerCase()}`}
                className={`mt-6 flex min-h-11 items-center justify-center rounded-xl px-5 text-sm font-bold transition ${
                  isGrowth
                    ? "bg-white text-[#181816] hover:bg-[#fff0eb]"
                    : "bg-[#ff5c35] text-white hover:bg-[#e7451f]"
                }`}
              >
                Choose {config.name}
              </Link>
              <p
                className={`mt-2 text-center text-[11px] ${isGrowth ? "text-white/55" : "text-[#827d74]"}`}
              >
                Secure checkout · Change or cancel anytime
              </p>
            </article>
          );
        })}
      </div>
    </>
  );
}
