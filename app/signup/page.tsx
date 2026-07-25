import type { Metadata } from "next";
import Link from "next/link";
import { Check } from "lucide-react";
import { AuthForm } from "@/components/brandforge/auth-form";
import { BrandMark } from "@/components/brandforge/brand-mark";
import { Card } from "@/components/ui/card";
import { isPlanKey, PLAN_CONFIG } from "@/lib/billing/plans";

export const metadata: Metadata = { title: "Create account" };

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string }>;
}) {
  const params = await searchParams;
  const selectedPlan =
    isPlanKey(params.plan) && params.plan !== "FREE" ? params.plan : "FREE";
  const nextPath =
    selectedPlan === "FREE"
      ? "/app/onboarding"
      : `/app/onboarding?next=${encodeURIComponent(`/app/settings/billing?plan=${selectedPlan}`)}`;
  const plan = PLAN_CONFIG[selectedPlan];
  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      <section className="flex flex-col bg-[#f6f5f0] p-6 sm:p-10">
        <BrandMark />
        <div className="mx-auto my-auto w-full max-w-md py-14">
          <p className="eyebrow mb-4">YOUR AI CREATIVE EMPLOYEE</p>
          <h1 className="text-4xl font-semibold tracking-[-.05em]">
            Start creating with BrandForge.
          </h1>
          <p className="mt-3 text-[#6c6962]">
            Create your account and teach BrandForge what makes your business
            different. Every workspace starts with usable generation credits.
          </p>
          <div className="mt-5 grid gap-2 text-sm text-[#5d5a53]">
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
          </div>
          <Card className="mt-8 p-6 sm:p-8">
            <AuthForm mode="signup" nextPath={nextPath} />
          </Card>
          <p className="mt-4 text-center text-xs leading-5 text-[#77736b]">
            No card is required for Free. Paid plans use secure Stripe Checkout.{" "}
            <Link className="underline underline-offset-4" href="/pricing">
              See pricing details
            </Link>
            .
          </p>
        </div>
      </section>
      <aside className="surface-grid hidden bg-[#efece3] p-12 lg:grid lg:place-items-center">
        <div className="aspect-square w-full max-w-lg rotate-[-2deg] rounded-[30px] bg-[#ff5c35] p-12 text-white shadow-2xl">
          <p className="text-sm font-bold tracking-[.16em]">A CLEAR BRIEF IN</p>
          <p className="mt-10 text-6xl font-semibold leading-[.92] tracking-[-.07em]">
            A polished creative out.
          </p>
          <div className="mt-14 h-px bg-white/35" />
          <p className="mt-6 max-w-sm text-lg text-white/80">
            Brand strategy, copy, imagery and exact composition, working as one.
          </p>
        </div>
      </aside>
    </main>
  );
}
