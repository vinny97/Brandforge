import { redirect } from "next/navigation";
import { CalendarDays, Check, LockKeyhole, Send, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CheckoutLoadingButton } from "@/components/billing/checkout-loading-button";
import { requireUser } from "@/lib/auth/require-user";
import { getCurrentWorkspace } from "@/lib/auth/workspace-access";
import {
  billingGateIsRequired,
  billingStatusAllowsAccess,
  safeBillingReturnPath,
} from "@/lib/billing/policies";
import { isStripeBillingEnabled } from "@/lib/billing/config";
import { annualPricePence, PLAN_CONFIG } from "@/lib/billing/plans";
import { ensureWorkspaceBilling } from "@/lib/billing/credits";
import { getWorkspaceBilling } from "@/lib/billing/stripe";
import { getInternalTestWorkspaceForWorkspace } from "@/lib/internal-testing/access";
import {
  canUseFreeTestAccount,
  isConversionOnboardingEnabledForWorkspace,
} from "@/lib/config/features";
import { activateFreeTestAccount } from "@/app/actions/free-test-account";
import { ContentPreview } from "@/components/onboarding/content-preview";
import { countPlannedOnboardingIdeas } from "@/lib/onboarding/conversion/activation";
import { canShowUpgradeMoment } from "@/lib/onboarding/conversion/quality-gate";
import { listOnboardingPreview } from "@/lib/onboarding/preview-service";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isInternalAdminEmail } from "@/lib/brandforge/page-context";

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
  if (isInternalAdminEmail(user.email)) redirect(returnTo);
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

  const conversionOnboardingEnabled = isConversionOnboardingEnabledForWorkspace(
    membership.workspace_id,
  );
  let preview: Awaited<ReturnType<typeof listOnboardingPreview>> = null;
  let previewBrand: { id: string; name: string | null } | null = null;
  let plannedIdeaCount = 0;
  let previewReady = false;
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
          ensureReadyUserId: conversionOnboardingEnabled ? user.id : undefined,
          workspaceId: membership.workspace_id,
        });
        plannedIdeaCount = await countPlannedOnboardingIdeas(admin, brand.id);
        previewReady = canShowUpgradeMoment(preview?.items ?? []).ready;
      }
    }
  } catch {
    // A transient hydration problem belongs before checkout. The finishing
    // step will keep polling and retrying without exposing an empty paywall.
    previewReady = false;
  }
  if (conversionOnboardingEnabled && previewBrand && !previewReady) {
    const next = new URLSearchParams({
      brandId: previewBrand.id,
      step: "creating",
      returnTo,
    });
    redirect(`/app/onboarding?${next.toString()}`);
  }
  const canManage = ["OWNER", "ADMIN"].includes(membership.role);
  const billingReady = isStripeBillingEnabled();

  return (
    <div className="bg-[#faf9f5] px-1 py-4 text-[#171716] sm:px-6 sm:py-10">
      <div className="mx-auto max-w-6xl">
        <section className="mx-auto mt-2 max-w-3xl text-center sm:mt-8">
          <p className="text-xs font-bold uppercase tracking-[.16em] text-[#c24a2d]">
            Unlock after your free preview
          </p>
          <h1 className="mt-2.5 text-3xl font-semibold leading-tight tracking-[-.05em] sm:mt-3 sm:text-5xl">
            Choose your plan to unlock BrandForge.
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-[#6c6962] sm:mt-4 sm:text-base sm:leading-7">
            Your two personalised posts are ready, built from your confirmed
            business details. Subscribe to keep these posts and unlock the rest
            of your content calendar, scheduling and publishing. Checkout is
            handled securely by Stripe and you can cancel anytime.
          </p>
          <div className="mt-4 lg:hidden">
            <a
              href="#plans"
              className="inline-flex min-h-11 items-center justify-center rounded-full bg-[#181816] px-5 text-sm font-semibold text-white"
            >
              Jump to plans ↓
            </a>
          </div>
        </section>

        <section className="mt-6 grid items-start gap-7 sm:mt-8 lg:mt-10 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="min-w-0">
            {previewBrand ? (
              <ContentPreview
                brandId={previewBrand.id}
                brandName={previewBrand.name}
                preview={preview}
                plannedIdeaCount={plannedIdeaCount}
                showUpgrade={false}
              />
            ) : (
              <PreviewPreparing />
            )}
          </div>
          <aside id="plans" className="scroll-mt-4 lg:sticky lg:top-6">
            <CheckoutPlanPicker
              workspaceId={membership.workspace_id}
              returnTo={returnTo}
              canManage={canManage}
              billingReady={billingReady}
            />
          </aside>
        </section>

        {params.checkout === "cancelled" && (
          <p className="mx-auto mt-7 max-w-3xl rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-900">
            Checkout was cancelled. Select a plan when you are ready to unlock
            your workspace.
          </p>
        )}
        {params.checkout === "unavailable" && (
          <p className="mx-auto mt-7 max-w-3xl rounded-2xl border border-[#f0cbc1] bg-[#fff1ed] px-5 py-4 text-sm text-[#9f3219]">
            We could not open secure checkout. Please try again shortly.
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

function PreviewPreparing() {
  return (
    <div className="rounded-[28px] border border-[#e7e3ea] bg-white/95 p-6 text-center shadow-[0_16px_40px_rgba(35,31,49,.06)] sm:p-8">
      <Sparkles className="mx-auto text-[#8255a5]" size={27} />
      <h2 className="mt-3 text-xl font-semibold tracking-[-.04em]">
        Your personalised preview is on its way
      </h2>
      <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#6c6962]">
        We&apos;ll reveal two finished posts here as soon as your confirmed
        brand details reach the creative queue.
      </p>
    </div>
  );
}

function CheckoutPlanPicker({
  workspaceId,
  returnTo,
  canManage,
  billingReady,
}: {
  workspaceId: string;
  returnTo: string;
  canManage: boolean;
  billingReady: boolean;
}) {
  if (!canManage || !billingReady) {
    return (
      <p className="rounded-2xl border border-[#f0cbc1] bg-[#fff1ed] p-5 text-center text-sm leading-6 text-[#9f3219]">
        {canManage
          ? "Subscriptions are not configured yet. Please contact BrandForge support."
          : "Only a workspace owner or administrator can subscribe to a plan."}
      </p>
    );
  }

  return (
    <div className="grid gap-4">
      <div className="rounded-[24px] border border-[#dedbd1] bg-white p-5 shadow-[0_12px_30px_rgba(24,24,22,.06)]">
        <p className="text-xs font-bold uppercase tracking-[.14em] text-[#c24a2d]">
          Unlock your plan
        </p>
        <p className="mt-2 text-sm leading-6 text-[#6c6962]">
          Keep these two posts, unlock 20+ more ideas and turn them into a
          schedule for Instagram and TikTok.
        </p>
      </div>

      {(["STARTER", "GROWTH"] as const).map((plan) => {
        const details = PLAN_CONFIG[plan];
        const growth = plan === "GROWTH";
        return (
          <article
            key={plan}
            className={`rounded-[24px] border p-5 shadow-[0_12px_30px_rgba(24,24,22,.07)] ${growth ? "border-[#181816] bg-[#181816] text-white" : "border-[#dedbd1] bg-white"}`}
          >
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-xl font-semibold">{details.name}</h2>
              <span
                className={
                  growth ? "text-sm text-white/75" : "text-sm text-[#6c6962]"
                }
              >
                {price(details.monthlyPricePence)}/mo
              </span>
            </div>
            <p
              className={`mt-1 text-xs leading-5 ${growth ? "text-white/70" : "text-[#716e66]"}`}
            >
              {details.description}
            </p>
            <ul className="mt-4 space-y-2 text-xs leading-5">
              {planFeatures[plan].slice(0, 3).map((feature) => (
                <li key={feature} className="flex gap-2">
                  <Check
                    size={15}
                    className={
                      growth
                        ? "mt-0.5 shrink-0 text-[#ffb49f]"
                        : "mt-0.5 shrink-0 text-[#ff5c35]"
                    }
                  />
                  <span>{feature}</span>
                </li>
              ))}
            </ul>
            <div className="mt-5 grid gap-2">
              <SubscriptionCheckoutButton
                workspaceId={workspaceId}
                plan={plan}
                interval="MONTHLY"
                returnTo={returnTo}
                className={
                  growth ? "bg-white text-[#181816] hover:bg-[#fff0eb]" : ""
                }
              >
                Subscribe · {price(details.monthlyPricePence)}/mo
              </SubscriptionCheckoutButton>
              <SubscriptionCheckoutButton
                workspaceId={workspaceId}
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
              </SubscriptionCheckoutButton>
            </div>
          </article>
        );
      })}

      <div className="rounded-[24px] border border-[#e1d9ea] bg-[#fdfaff] p-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#342c3d]">
          <CalendarDays size={17} className="text-[#8255a5]" />
          Your first week, ready to schedule
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2 text-center text-[10px] font-semibold text-[#6d6176]">
          {["Mon", "Wed", "Fri"].map((day, index) => (
            <div
              key={day}
              className="rounded-xl border border-[#e5ddec] bg-white p-2"
            >
              <span>{day}</span>
              <div className="mt-2 flex justify-center gap-1 text-[#8255a5]">
                {index === 1 ? <Send size={12} /> : <Sparkles size={12} />}
              </div>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs leading-5 text-[#766c7e]">
          Edit once, then schedule for Instagram and TikTok from one calendar.
        </p>
      </div>
    </div>
  );
}

function SubscriptionCheckoutButton({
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
        idleLabel={typeof children === "string" ? children : "Subscribe"}
        loadingLabel="Opening secure checkout…"
      />
    </form>
  );
}
