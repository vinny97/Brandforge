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
    "2 free preview posts, then unlock +20 more ideas",
    "1 brand workspace",
    "100 AI credits every month",
    "5 connected social channels",
    "Brand context and content calendar",
    "Create, edit, schedule and publish",
    "Instagram and TikTok publishing",
    "No BrandForge watermark",
  ],
  GROWTH: [
    "2 free preview posts, then unlock +20 more ideas",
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
      <div className="mx-auto mt-6 flex w-full max-w-sm rounded-full border border-[rgba(106,75,88,0.13)] bg-[rgba(255,252,248,0.88)] p-1 shadow-[0_10px_30px_rgba(89,55,70,0.08)] backdrop-blur sm:mt-8 sm:inline-flex sm:w-auto sm:max-w-none">
        {(["MONTHLY", "ANNUAL"] as const).map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => setInterval(value)}
            className={`flex min-h-11 flex-1 items-center justify-center rounded-full px-3 py-2 text-xs font-bold transition sm:flex-initial sm:px-5 sm:py-2.5 sm:text-sm ${
              interval === value
                ? "bg-[#392A34] text-[#FFF8F3] shadow-sm"
                : "text-[#74606A] hover:text-[#392A34]"
            }`}
          >
            <span>{value === "MONTHLY" ? "Pay monthly" : "Pay annually"}</span>
            {value === "ANNUAL" && (
              <span className="ml-1.5 rounded-full bg-[rgba(22,115,75,0.12)] px-1.5 py-0.5 text-[10px] text-[#16734b] sm:ml-2 sm:px-2 sm:text-[11px]">
                Save 20%
              </span>
            )}
          </button>
        ))}
      </div>

      <div className="mx-auto mt-6 grid w-full max-w-5xl gap-5 sm:mt-8 lg:grid-cols-2">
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
              className={`relative overflow-hidden rounded-[20px] border p-5 shadow-[0_18px_50px_rgba(89,55,70,0.1)] sm:rounded-[22px] sm:p-7 ${
                isGrowth
                  ? "border-[rgba(57,42,52,0.2)] bg-gradient-to-br from-[#4a3642] via-[#392A34] to-[#2e2229] text-[#FFF8F3]"
                  : "border-[rgba(106,75,88,0.13)] bg-[rgba(255,252,248,0.88)] text-[#392A34] backdrop-blur"
              }`}
            >
              {isGrowth && (
                <div className="absolute right-0 top-0 rounded-bl-2xl bg-[#F7B494] px-3 py-1.5 text-[11px] font-extrabold tracking-wide text-[#5c2e22] sm:px-4 sm:py-2 sm:text-xs">
                  MOST POPULAR
                </div>
              )}
              <div
                className={`flex items-center gap-2 ${isGrowth ? "pr-28 sm:pr-32" : ""}`}
              >
                {isGrowth && <Sparkles size={18} className="shrink-0 text-[#F7B494]" />}
                <p
                  className={`text-xs font-extrabold tracking-[.16em] ${isGrowth ? "text-[#F7B494]" : "text-[#F36A4A]"}`}
                >
                  {isGrowth ? "FOR GROWING TEAMS" : "FOR FOCUSED CREATORS"}
                </p>
              </div>
              <h2 className="mt-3 text-2xl font-semibold tracking-tight">
                {config.name}
              </h2>
              <p
                className={`mt-2 max-w-md text-sm leading-6 ${isGrowth ? "text-[rgba(255,248,243,0.72)]" : "text-[#74606A]"}`}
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
                  className={`mb-1.5 text-sm ${isGrowth ? "text-[rgba(255,248,243,0.65)]" : "text-[#74606A]"}`}
                >
                  / month
                </span>
              </div>
              {isAnnual ? (
                <p
                  className={`mt-1.5 text-xs ${isGrowth ? "text-[#F7B494]" : "text-[#F36A4A]"}`}
                >
                  {pounds(annual)} billed yearly — save{" "}
                  {pounds(config.monthlyPricePence * 12 - annual)}
                </p>
              ) : (
                <p
                  className={`mt-1.5 text-xs ${isGrowth ? "text-[rgba(255,248,243,0.6)]" : "text-[#9a8790]"}`}
                >
                  Switch to annual to save 20% and receive bonus credits.
                </p>
              )}

              <div
                className={`mt-5 rounded-xl border px-4 py-3 ${isGrowth ? "border-[rgba(255,248,243,0.14)] bg-[rgba(255,248,243,0.08)]" : "border-[rgba(106,75,88,0.12)] bg-[rgba(255,241,232,0.55)]"}`}
              >
                <p
                  className={`text-sm font-bold ${isGrowth ? "text-[#FFF8F3]" : "text-[#392A34]"}`}
                >
                  {credits.toLocaleString()} AI credits{" "}
                  {isAnnual ? "per year" : "per month"}
                </p>
                {isAnnual && (
                  <p
                    className={`mt-1 text-xs ${isGrowth ? "text-[rgba(255,248,243,0.65)]" : "text-[#74606A]"}`}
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
                    className={`flex gap-2 text-xs leading-5 ${isGrowth ? "text-[rgba(255,248,243,0.85)]" : "text-[#74606A]"}`}
                  >
                    <Check
                      size={15}
                      className={isGrowth ? "text-[#F7B494]" : "text-[#F36A4A]"}
                      aria-hidden="true"
                    />
                    {feature}
                  </li>
                ))}
              </ul>
              <Link
                href={`/signup?plan=${plan}&billing=${interval.toLowerCase()}`}
                className={`mt-6 flex min-h-11 items-center justify-center rounded-full px-5 text-sm font-bold transition ${
                  isGrowth
                    ? "bg-[#FFF8F3] text-[#392A34] hover:bg-[#FFF1E8]"
                    : "bg-gradient-to-br from-[#F47A5A] to-[#EA5C48] text-[#fffaf7] shadow-[0_12px_28px_rgba(234,92,72,0.28)] hover:brightness-105"
                }`}
              >
                Choose {config.name}
              </Link>
              <p
                className={`mt-2 text-center text-[11px] ${isGrowth ? "text-[rgba(255,248,243,0.55)]" : "text-[#9a8790]"}`}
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
