import type { Metadata } from "next";
import { Check } from "lucide-react";
import { AuthForm } from "@/components/brandforge/auth-form";
import { BrandMark } from "@/components/brandforge/brand-mark";
import { Card } from "@/components/ui/card";
import { isPlanKey, PLAN_CONFIG } from "@/lib/billing/plans";

export const metadata: Metadata = { title: "Create account" };

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{
    plan?: string;
    next?: string;
    onboardingClaim?: string;
    claimToken?: string;
  }>;
}) {
  const params = await searchParams;
  const selectedPlan =
    isPlanKey(params.plan) && params.plan !== "FREE" ? params.plan : "STARTER";
  const claim = (params.onboardingClaim ?? params.claimToken ?? "").trim();
  const nextPath =
    params.next ??
    (claim
      ? `/app/onboarding?onboardingClaim=${encodeURIComponent(claim)}`
      : "/app/onboarding");
  const plan = PLAN_CONFIG[selectedPlan];
  return (
    <main className="grid min-h-dvh bg-[#f6f5f0] lg:h-dvh lg:grid-cols-[minmax(560px,1.08fr)_minmax(420px,.92fr)] lg:overflow-hidden">
      <section className="flex min-h-0 flex-col p-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))] sm:p-7 lg:p-8">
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
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-[#5d5a53]">
            <span className="flex items-center gap-2">
              <Check className="text-[#ff5c35]" size={15} /> Selected plan:{" "}
              {plan.name}
            </span>
            <span className="flex items-center gap-2">
              <Check className="text-[#ff5c35]" size={15} />{" "}
              {plan.monthlyCredits} monthly generation credits
            </span>
            <span className="flex items-center gap-2">
              <Check className="text-[#ff5c35]" size={15} /> Instagram and
              TikTok content
            </span>
            <span className="flex items-center gap-2">
              <Check className="text-[#ff5c35]" size={15} /> 3-day trial after
              your business setup
            </span>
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
