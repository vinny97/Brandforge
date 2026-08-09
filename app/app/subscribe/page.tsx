import { redirect } from "next/navigation";
import { Check, LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CheckoutLoadingButton } from "@/components/billing/checkout-loading-button";
import { requireUser } from "@/lib/auth/require-user";
import { getCurrentWorkspace } from "@/lib/auth/workspace-access";
import {
  BILLING_TRIAL_DAYS,
  billingGateIsRequired,
  billingStatusAllowsAccess,
  safeBillingReturnPath,
} from "@/lib/billing/policies";
import { isStripeBillingEnabled } from "@/lib/billing/config";
import { annualPricePence, PLAN_CONFIG } from "@/lib/billing/plans";
import { ensureWorkspaceBilling } from "@/lib/billing/credits";
import { getWorkspaceBilling } from "@/lib/billing/stripe";
import { getInternalTestWorkspaceForWorkspace } from "@/lib/internal-testing/access";
import { canUseFreeTestAccount } from "@/lib/config/features";
import { activateFreeTestAccount } from "@/app/actions/free-test-account";
import { ContentPreview } from "@/components/onboarding/content-preview";
import { SubscribePreviewRefresh } from "@/components/onboarding/subscribe-preview-refresh";
import { countPlannedOnboardingIdeas } from "@/lib/onboarding/conversion/activation";
import { canShowUpgradeMoment } from "@/lib/onboarding/conversion/quality-gate";
import { listOnboardingPreview } from "@/lib/onboarding/preview-service";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const planFeatures = {
  STARTER: [
    "Unlock your full content plan (+20 more posts)",
    "100 AI credits each month",
    "One brand workspace",
    "Five social channels",
    "Schedule and publish without the free-preview limit",
  ],
  GROWTH: [
    "Unlock your full content plan (+20 more posts)",
    "300 AI credits each month",
    "Three brand workspaces",
    "Autopilot, video and approvals",
    "Priority generation for your whole calendar",
  ],
} as const;

function price(value: number) {
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
  }).format(value / 100);
}

export default async function SubscribePage({
  searchParams,
}: {
  searchParams: Promise<{ checkout?: string; returnTo?: string }>;
}) {
  const params = await searchParams;
  const returnTo = safeBillingReturnPath(params.returnTo);
  const user = await requireUser();
  const membership = await getCurrentWorkspace(user.id);
  if (!membership) redirect("/app/onboarding");

  const internalTestWorkspace = await getInternalTestWorkspaceForWorkspace(
    membership.workspace_id,
  );
  if (internalTestWorkspace || !billingGateIsRequired(isStripeBillingEnabled()))
    redirect(returnTo);

  await ensureWorkspaceBilling(membership.workspace_id);
  const subscription = await getWorkspaceBilling(membership.workspace_id);
  if (billingStatusAllowsAccess(subscription?.status)) redirect(returnTo);

  let preview: Awaited<ReturnType<typeof listOnboardingPreview>> = null;
  let previewBrand: { id: string; name: string | null } | null = null;
  let plannedIdeaCount = 0;
  try {
    const admin = createSupabaseAdminClient();
    const { data: onboarding } = await admin
      .from("workspace_onboarding")
      .select("brand_id")
      .eq("workspace_id", membership.workspace_id)
      .maybeSingle();
    if (onboarding?.brand_id) {
      const { data: brand } = await admin
        .from("brands")
        .select("id,name")
        .eq("id", onboarding.brand_id)
        .maybeSingle();
      if (brand) {
        previewBrand = brand;
        preview = await listOnboardingPreview(admin, brand.id, {
          ensureReadyUserId: user.id,
          workspaceId: membership.workspace_id,
        });
        plannedIdeaCount = await countPlannedOnboardingIdeas(admin, brand.id);
      }
    }
  } catch {
    // Checkout must remain available even if preview hydration is delayed.
  }
  const previewReady = Boolean(
    preview && canShowUpgradeMoment(preview.items).ready,
  );

  const canManage = ["OWNER", "ADMIN"].includes(membership.role);
  const billingReady = isStripeBillingEnabled();

  return (
    <div className="min-h-screen bg-[#faf9f5] px-4 py-8 text-[#171716] sm:px-6 sm:py-12">
      <div className="mx-auto max-w-5xl">
        <section className="mx-auto mt-12 max-w-3xl text-center">
          <p className="text-xs font-bold uppercase tracking-[.16em] text-[#c24a2d]">
            Unlock after your free preview
          </p>
          <h1 className="mt-3 text-4xl font-semibold tracking-[-.06em] sm:text-5xl">
            Choose your plan to start your {BILLING_TRIAL_DAYS}-day trial.
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-7 text-[#6c6962]">
            {previewReady
              ? "Your personalised posts are ready below. A plan unlocks +20 more content ideas, scheduling and publishing."
              : "Your personalised posts are finishing in the background while you choose a plan. You can start your trial now — there is no need to wait here."}{" "}
            Add payment details securely in Stripe today — you will not be
            charged until your trial ends, and you can cancel before then.
          </p>
        </section>

        {previewReady && preview && previewBrand ? (
          <section className="mx-auto mt-10 max-w-5xl">
            <ContentPreview
              brandId={previewBrand.id}
              brandName={previewBrand.name}
              preview={preview}
              plannedIdeaCount={plannedIdeaCount}
              showUpgrade={false}
            />
          </section>
        ) : previewBrand ? (
          <section className="mx-auto mt-8 max-w-2xl rounded-2xl border border-[#e7e3ea] bg-white/90 px-5 py-4 text-center text-sm leading-6 text-[#6c6962] shadow-[0_12px_30px_rgba(35,31,49,.05)]">
            Your two personalised posts will appear here automatically when they
            finish. You can choose a plan now and go straight into the app after
            payment.
            <SubscribePreviewRefresh brandId={previewBrand.id} />
          </section>
        ) : null}

        {params.checkout === "cancelled" && (
          <p className="mx-auto mt-7 max-w-3xl rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-900">
            Checkout was cancelled. Select a plan when you are ready to start
            your trial.
          </p>
        )}
        {params.checkout === "unavailable" && (
          <p className="mx-auto mt-7 max-w-3xl rounded-2xl border border-[#f0cbc1] bg-[#fff1ed] px-5 py-4 text-sm text-[#9f3219]">
            We could not open secure checkout. Please try again shortly.
          </p>
        )}

        {canManage && billingReady ? (
          <div className="mt-10 grid gap-5 lg:grid-cols-2">
            {(["STARTER", "GROWTH"] as const).map((plan) => {
              const details = PLAN_CONFIG[plan];
              const growth = plan === "GROWTH";
              return (
                <article
                  key={plan}
                  className={`rounded-[28px] border p-6 shadow-[0_16px_36px_rgba(24,24,22,.09)] sm:p-7 ${growth ? "border-[#181816] bg-[#181816] text-white" : "border-[#dedbd1] bg-white"}`}
                >
                  <p
                    className={`text-xs font-bold uppercase tracking-[.16em] ${growth ? "text-[#ffb49f]" : "text-[#c24a2d]"}`}
                  >
                    {growth ? "For growing teams" : "For focused creators"}
                  </p>
                  <h2 className="mt-3 text-3xl font-semibold">
                    {details.name}
                  </h2>
                  <p
                    className={`mt-2 text-sm leading-6 ${growth ? "text-white/70" : "text-[#716e66]"}`}
                  >
                    {details.description}
                  </p>
                  <ul className="mt-6 space-y-3 text-sm">
                    {planFeatures[plan].map((feature) => (
                      <li key={feature} className="flex items-center gap-2">
                        <Check
                          size={16}
                          className={
                            growth ? "text-[#ffb49f]" : "text-[#ff5c35]"
                          }
                        />
                        {feature}
                      </li>
                    ))}
                  </ul>
                  <div className="mt-7 grid gap-3 sm:grid-cols-2">
                    <TrialCheckoutButton
                      workspaceId={membership.workspace_id}
                      plan={plan}
                      interval="MONTHLY"
                      returnTo={returnTo}
                      className={
                        growth
                          ? "bg-white text-[#181816] hover:bg-[#fff0eb]"
                          : ""
                      }
                    >
                      Start trial · {price(details.monthlyPricePence)}/mo
                    </TrialCheckoutButton>
                    <TrialCheckoutButton
                      workspaceId={membership.workspace_id}
                      plan={plan}
                      interval="ANNUAL"
                      returnTo={returnTo}
                      variant="outline"
                      className={
                        growth
                          ? "border-white/30 bg-transparent text-white hover:bg-white/10 hover:text-white"
                          : ""
                      }
                    >
                      Annual · {price(annualPricePence(plan))}/yr
                    </TrialCheckoutButton>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <p className="mx-auto mt-10 max-w-xl rounded-2xl border border-[#f0cbc1] bg-[#fff1ed] p-5 text-center text-sm text-[#9f3219]">
            {canManage
              ? "Subscriptions are not configured yet. Please contact BrandForge support."
              : "Only a workspace owner or administrator can start the trial."}
          </p>
        )}

        {canManage && canUseFreeTestAccount(user.email) && (
          <form
            action={activateFreeTestAccount}
            className="mx-auto mt-6 max-w-md text-center"
          >
            <input type="hidden" name="returnTo" value={returnTo} />
            <Button type="submit" variant="outline" className="w-full">
              Create free test account
            </Button>
            <p className="mt-2 text-xs text-[#77736b]">
              For product testing only. Includes the limited Free plan and no
              Stripe checkout.
            </p>
          </form>
        )}

        <div className="mx-auto mt-8 flex max-w-3xl items-center justify-center gap-2 text-center text-sm text-[#6c6962]">
          <LockKeyhole size={16} className="shrink-0 text-[#ff5c35]" />
          Payment details are collected by Stripe for paid plans.
        </div>
      </div>
    </div>
  );
}

function TrialCheckoutButton({
  workspaceId,
  plan,
  interval,
  returnTo,
  variant,
  className,
  children,
}: {
  workspaceId: string;
  plan: "STARTER" | "GROWTH";
  interval: "MONTHLY" | "ANNUAL";
  returnTo: string;
  variant?: "outline";
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <form action="/api/billing/checkout/subscription" method="post">
      <input type="hidden" name="workspaceId" value={workspaceId} />
      <input type="hidden" name="plan" value={plan} />
      <input type="hidden" name="billingInterval" value={interval} />
      <input type="hidden" name="returnTo" value={returnTo} />
      <CheckoutLoadingButton
        variant={variant}
        className={className}
        idleLabel={typeof children === "string" ? children : "Start trial"}
        loadingLabel="Opening secure checkout…"
      />
    </form>
  );
}
