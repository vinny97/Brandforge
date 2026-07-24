import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, CreditCard, ShieldCheck } from "lucide-react";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/require-user";
import {
  getCurrentWorkspace,
  requireWorkspaceAccess,
} from "@/lib/auth/workspace-access";
import {
  getBillingPresentation,
  getWorkspaceBilling,
} from "@/lib/billing/stripe";
import {
  billingStatusAllowsAccess,
  safeBillingReturnPath,
} from "@/lib/billing/policies";
import { BrandMark } from "@/components/brandforge/brand-mark";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Start free trial" };

export default async function BillingStartPage({
  searchParams,
}: {
  searchParams: Promise<{
    workspaceId?: string;
    returnTo?: string;
    billing?: string;
  }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const membership = params.workspaceId
    ? await requireWorkspaceAccess(user.id, params.workspaceId, [
        "OWNER",
        "ADMIN",
      ])
    : await getCurrentWorkspace(user.id);
  if (!membership) redirect("/app/onboarding");

  const returnTo = safeBillingReturnPath(params.returnTo);
  const billing = await getWorkspaceBilling(membership.workspace_id);
  const presentation = getBillingPresentation();
  const hasAccess = billingStatusAllowsAccess(billing?.status);

  return (
    <main className="min-h-screen bg-[#f6f5f0] p-6 sm:p-10">
      <div className="mx-auto max-w-5xl">
        <BrandMark />
        <div className="mt-12 grid items-start gap-8 lg:grid-cols-[1fr_430px]">
          <section className="pt-4">
            <p className="eyebrow mb-4">Seven days free</p>
            <h1 className="max-w-2xl text-5xl font-semibold tracking-[-.06em] sm:text-6xl">
              Put your first content week in motion.
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-8 text-[#6c6962]">
              Add your card securely with Stripe. You will not be charged today.
              Your selected plan starts after {presentation.trialDays} days
              unless you cancel.
            </p>
            <div className="mt-8 grid gap-4 text-sm text-[#4f4c45]">
              <span className="flex items-center gap-3">
                <CreditCard className="text-[#ff5c35]" size={20} />
                Card details stay with Stripe
              </span>
              <span className="flex items-center gap-3">
                <ShieldCheck className="text-[#ff5c35]" size={20} />
                Cancel at any time from the billing portal
              </span>
              <span className="flex items-center gap-3">
                <CheckCircle2 className="text-[#ff5c35]" size={20} />
                Instagram and TikTok content included
              </span>
            </div>
          </section>

          <Card className="p-6 sm:p-8">
            {params.billing === "cancelled" && (
              <p className="mb-5 rounded-xl bg-[#fff8e7] px-4 py-3 text-sm text-[#795b18]">
                Checkout was cancelled. Your account is safe and no charge was
                made.
              </p>
            )}
            {["unavailable", "invalid"].includes(params.billing ?? "") && (
              <p className="mb-5 rounded-xl bg-[#fff1ed] px-4 py-3 text-sm text-[#9f3219]">
                Billing is not available yet. Please try again after the Stripe
                account has been connected.
              </p>
            )}
            {params.billing === "processing" && (
              <p className="mb-5 rounded-xl bg-[#eef5ff] px-4 py-3 text-sm text-[#315c8d]">
                Stripe is still confirming the subscription. Refresh this page
                in a moment.
              </p>
            )}

            <p className="text-xs font-bold uppercase tracking-[.14em] text-[#8a867e]">
              {presentation.planName}
            </p>
            <p className="mt-3 text-3xl font-semibold tracking-[-.045em]">
              {presentation.priceDisplay}
            </p>
            <p className="mt-2 text-sm leading-6 text-[#6c6962]">
              Charged only after your {presentation.trialDays}-day trial.
            </p>

            {hasAccess ? (
              <div className="mt-7 grid gap-3">
                <p className="rounded-xl bg-[#eff8f1] px-4 py-3 text-sm text-[#265f39]">
                  Your {billing.status === "trialing" ? "free trial" : "plan"} is
                  active.
                </p>
                <Link
                  href={returnTo}
                  className="inline-flex h-13 items-center justify-center rounded-full bg-[#171716] px-7 font-semibold text-white"
                >
                  Continue to BrandForge
                </Link>
                <form action="/api/stripe/portal" method="post">
                  <input
                    type="hidden"
                    name="workspaceId"
                    value={membership.workspace_id}
                  />
                  <Button className="w-full" variant="outline" type="submit">
                    Manage billing
                  </Button>
                </form>
              </div>
            ) : (
              <form
                action="/api/stripe/checkout"
                method="post"
                className="mt-7 grid gap-3"
              >
                <input
                  type="hidden"
                  name="workspaceId"
                  value={membership.workspace_id}
                />
                <input type="hidden" name="returnTo" value={returnTo} />
                <Button
                  className="w-full"
                  size="lg"
                  type="submit"
                  disabled={!presentation.enabled}
                >
                  Start free trial with Stripe
                </Button>
                <p className="text-center text-xs leading-5 text-[#7d7971]">
                  By continuing, you agree to the{" "}
                  <Link className="underline" href="/terms">
                    Terms
                  </Link>{" "}
                  and automatic renewal described there.
                </p>
              </form>
            )}
          </Card>
        </div>
      </div>
    </main>
  );
}
