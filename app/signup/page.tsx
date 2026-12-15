import type { Metadata } from "next";
import { Check, ShieldCheck } from "lucide-react";
import { AuthForm } from "@/components/brandforge/auth-form";
import { BrandMark } from "@/components/brandforge/brand-mark";
import { Card } from "@/components/ui/card";
import {
  annualPricePence,
  creditsForPlan,
  parseBillingIntervalQuery,
  parsePaidPlanQuery,
  PLAN_CONFIG,
} from "@/lib/billing/plans";

export const metadata: Metadata = { title: "Create account" };

function formatGbp(pence: number) {
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
  }).format(pence / 100);
}

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{
    plan?: string;
    billing?: string;
    interval?: string;
    next?: string;
    onboardingClaim?: string;
    claimToken?: string;
  }>;
}) {
  const params = await searchParams;
  const selectedPlan = parsePaidPlanQuery(params.plan, "STARTER");
  const billingInterval = parseBillingIntervalQuery(
    params.billing,
    params.interval,
    "MONTHLY",
  );
  const isAnnual = billingInterval === "ANNUAL";
  const claim = (params.onboardingClaim ?? params.claimToken ?? "").trim();
  const nextPath =
    params.next ??
    (claim
      ? `/app/onboarding?onboardingClaim=${encodeURIComponent(claim)}`
      : "/app/onboarding");
  const plan = PLAN_CONFIG[selectedPlan];
  const annualTotalPence = annualPricePence(selectedPlan);
  const annualMonthlyEquivalentPence = Math.round(annualTotalPence / 12);
  const annualSavingsPence = plan.monthlyPricePence * 12 - annualTotalPence;
  const displayMonthlyPence = isAnnual
    ? annualMonthlyEquivalentPence
    : plan.monthlyPricePence;
  const credits = creditsForPlan(selectedPlan, billingInterval);

  return (
    <main className="grid min-h-dvh bg-[#f6f5f0] lg:h-dvh lg:grid-cols-[minmax(560px,1.08fr)_minmax(420px,.92fr)] lg:overflow-hidden">
      <section className="flex min-h-0 flex-col overflow-y-auto p-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))] sm:p-7 lg:p-8">
        <BrandMark />
        <div className="mx-auto my-auto w-full max-w-[520px] py-4 sm:py-5">
          <p className="eyebrow mb-2.5">Create your account</p>
          <h1 className="text-[1.75rem] font-semibold leading-tight tracking-[-.05em] sm:text-[2.15rem]">
            Start creating with BrandForge.
          </h1>
          <p className="mt-2 max-w-lg text-sm leading-6 text-[#6c6962]">
            {claim
              ? "Your website scan is ready to save. Create an account to continue your content plan without re-entering the domain."
              : "Give BrandForge the context it needs to create content that sounds and looks like your business."}
          </p>

          <div className="mt-3.5 rounded-2xl border border-[#e3dfd6] bg-white/85 px-4 py-3 text-xs text-[#5d5a53]">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-[#171716]">
                  {plan.name} plan
                </span>
                <span className="rounded-full bg-[#fff1e8] px-2 py-0.5 text-[11px] font-semibold text-[#d94d26]">
                  {isAnnual ? "Annual · Save 20%" : "Monthly"}
                </span>
              </div>
              <div className="text-right">
                <span className="text-sm font-bold text-[#171716]">
                  {formatGbp(displayMonthlyPence)}
                </span>
                <span className="text-[#6c6962]">/mo</span>
              </div>
            </div>
            <p className="mt-1 text-[11px] text-[#6c6962]">
              {isAnnual
                ? `${formatGbp(annualTotalPence)} billed yearly after your 3-day free trial (save ${formatGbp(annualSavingsPence)}/yr).`
                : `${formatGbp(plan.monthlyPricePence)} billed monthly after your 3-day free trial.`}
            </p>
            <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1">
              <span className="flex items-center gap-1.5">
                <Check className="text-[#ff5c35]" size={14} />{" "}
                {credits.toLocaleString()} AI credits{" "}
                {isAnnual ? "per year" : "per month"}
              </span>
              <span className="flex items-center gap-1.5">
                <Check className="text-[#ff5c35]" size={14} /> Instagram and
                TikTok content
              </span>
            </div>
            <p className="mt-2.5 flex items-start gap-1.5 border-t border-[#eeebe4] pt-2 text-[11px] leading-4 text-[#6c6962]">
              <ShieldCheck
                size={14}
                className="mt-0.5 shrink-0 text-[#ff5c35]"
                aria-hidden="true"
              />
              <span>
                No card needed to create your account or preview your first 2
                posts. When you start your 3-day free trial, card details are
                collected at Stripe checkout with £0 charged today — cancel
                anytime before day 3 ends.
              </span>
            </p>
          </div>

          <Card className="mt-4 p-4 sm:p-5">
            <AuthForm mode="signup" nextPath={nextPath} />
          </Card>
        </div>
      </section>
      <aside className="surface-grid hidden min-h-0 bg-[#efece3] p-8 lg:grid lg:place-items-center">
        <div className="flex aspect-square w-full max-w-[500px] rotate-[-2deg] flex-col rounded-[28px] bg-[#ff5c35] p-10 text-white shadow-2xl">
          <p className="text-sm font-bold tracking-[.16em]">A CLEAR BRIEF IN</p>
          <p className="mt-8 text-5xl font-semibold leading-[.92] tracking-[-.07em]">
            A polished creative out.
          </p>
          <div className="mt-auto h-px bg-white/35" />
          <p className="mt-5 max-w-sm text-base text-white/80">
            Brand strategy, copy, imagery and exact composition, working as one.
          </p>
        </div>
      </aside>
    </main>
  );
}
