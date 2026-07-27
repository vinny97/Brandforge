import { Coins, CreditCard, ExternalLink, Sparkles } from "lucide-react";
import { getBrandForgePageContext } from "@/lib/brandforge/page-context";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { getWorkspaceBilling } from "@/lib/billing/stripe";
import { getWorkspaceCreditBalance } from "@/lib/billing/credits";
import {
  annualPricePence,
  creditsForPlan,
  isPlanKey,
  PLAN_CONFIG,
  type BillingInterval,
  type PlanKey,
} from "@/lib/billing/plans";
import { CREDIT_PACKS } from "@/lib/billing/credit-packs";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { Button } from "@/components/ui/button";

export default async function BillingSettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ checkout?: string }>;
}) {
  const params = await searchParams;
  const context = await getBrandForgePageContext();
  const membership = await requireWorkspaceAccess(
    context.user.id,
    context.workspaceId,
  );
  const canManage = ["OWNER", "ADMIN"].includes(membership.role);
  const [subscription, credits, transactionsResult] = await Promise.all([
    getWorkspaceBilling(context.workspaceId),
    getWorkspaceCreditBalance(context.workspaceId),
    createSupabaseAdminClient()
      .from("credit_transactions")
      .select("*")
      .eq("workspace_id", context.workspaceId)
      .order("created_at", { ascending: false })
      .limit(10),
  ]);
  if (transactionsResult.error) throw transactionsResult.error;
  const plan: PlanKey = isPlanKey(subscription?.plan)
    ? subscription.plan
    : "FREE";
  const planConfig = PLAN_CONFIG[plan];
  const billingInterval: BillingInterval =
    subscription?.billing_interval === "ANNUAL" ? "ANNUAL" : "MONTHLY";
  const total =
    credits.monthly_credits_remaining + credits.purchased_credits_remaining;
  const usedPercent = Math.min(
    100,
    Math.max(
      0,
      ((credits.monthly_credits_allowance - credits.monthly_credits_remaining) /
        Math.max(credits.monthly_credits_allowance, 1)) *
        100,
    ),
  );

  return (
    <div className="space-y-7">
      {params.checkout === "credits_success" && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          Payment received. Your credits will appear as soon as Stripe confirms
          the payment.
        </div>
      )}
      {params.checkout === "cancelled" && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          Checkout was cancelled and no payment was taken.
        </div>
      )}
      {params.checkout === "plan_updated" && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          Your plan has been updated. Stripe will show any applicable prorated
          charge on your next invoice.
        </div>
      )}
      {params.checkout === "downgrade_in_portal" && (
        <div className="rounded-2xl border border-[#e6d9f5] bg-[#faf5ff] p-4 text-sm text-[#643986]">
          To keep your current Growth access until the end of the billing
          period, schedule this downgrade from Manage subscription.
        </div>
      )}

      <section className="grid gap-5 lg:grid-cols-[1.1fr_.9fr]">
        <article className="rounded-[26px] border border-[#e9e6ef] bg-white p-6 shadow-sm">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[.14em] text-[#918c99]">
                Current plan
              </p>
              <h2 className="mt-2 text-2xl font-semibold">{planConfig.name}</h2>
              <p className="mt-1 text-sm text-[#716d79]">
                {billingInterval === "ANNUAL" && plan !== "FREE"
                  ? `£${(annualPricePence(plan) / 100).toFixed(2)} per year`
                  : planConfig.priceDisplay}
              </p>
            </div>
            <span className="rounded-full bg-[#f3e9ff] px-3 py-1 text-xs font-bold uppercase text-[#643986]">
              {subscription?.status === "active"
                ? "Active"
                : plan === "FREE"
                  ? "Free"
                  : String(subscription?.status ?? "Pending").replaceAll(
                      "_",
                      " ",
                    )}
            </span>
          </div>
          {subscription?.current_period_ends_at && (
            <p className="mt-5 text-sm text-[#716d79]">
              {subscription.cancel_at_period_end ? "Ends" : "Renews"}{" "}
              {new Date(subscription.current_period_ends_at).toLocaleDateString(
                "en-GB",
                {
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                },
              )}
            </p>
          )}
          {canManage && subscription?.stripe_customer_id && (
            <form
              action="/api/billing/customer-portal"
              method="post"
              className="mt-5"
            >
              <input
                type="hidden"
                name="workspaceId"
                value={context.workspaceId}
              />
              <Button type="submit" variant="outline">
                Manage subscription
                <ExternalLink size={15} />
              </Button>
            </form>
          )}
        </article>

        <article className="rounded-[26px] bg-[#221f2b] p-6 text-white shadow-[0_18px_42px_rgba(42,31,61,.18)]">
          <div className="flex items-center gap-2 text-[#d7b9ff]">
            <Coins size={19} />
            <p className="text-xs font-bold uppercase tracking-[.14em]">
              Available credits
            </p>
          </div>
          <p className="mt-3 text-4xl font-semibold">{total}</p>
          <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/15">
            <div
              className="h-full rounded-full bg-[#c487ff]"
              style={{ width: `${100 - usedPercent}%` }}
            />
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-xl bg-white/8 p-3">
              <span className="text-white/60">Monthly</span>
              <strong className="mt-1 block text-lg">
                {credits.monthly_credits_remaining}
              </strong>
            </div>
            <div className="rounded-xl bg-white/8 p-3">
              <span className="text-white/60">Top-up</span>
              <strong className="mt-1 block text-lg">
                {credits.purchased_credits_remaining}
              </strong>
            </div>
          </div>
        </article>
      </section>

      {canManage && (
        <section>
          <div className="mb-5 flex items-center gap-2">
            <Sparkles size={18} className="text-[#7b45a0]" />
            <div>
              <h2 className="text-xl font-semibold">Choose your plan</h2>
              <p className="mt-0.5 text-sm text-[#716d79]">
                Save 20% and get a bonus month of credits on annual billing.
              </p>
            </div>
          </div>
          <div className="grid gap-5 md:grid-cols-2">
            {(["STARTER", "GROWTH"] as const).map((candidate) => {
              const config = PLAN_CONFIG[candidate];
              const growth = candidate === "GROWTH";
              return (
                <article
                  key={candidate}
                  className={`relative overflow-hidden rounded-[26px] border p-6 shadow-[0_14px_30px_rgba(51,29,65,.08)] ${growth ? "border-[#4d2b6e] bg-[#251b31] text-white" : "border-[#ece4f1] bg-white text-[#251b31]"}`}
                >
                  {growth && (
                    <span className="absolute right-0 top-0 rounded-bl-2xl bg-[#d9a8ff] px-3 py-1.5 text-[10px] font-extrabold tracking-wide text-[#291735]">
                      MOST POPULAR
                    </span>
                  )}
                  <p
                    className={`text-[10px] font-extrabold tracking-[.16em] ${growth ? "text-[#e7c8ff]" : "text-[#8b5aaa]"}`}
                  >
                    {growth ? "FOR GROWING TEAMS" : "FOR FOCUSED CREATORS"}
                  </p>
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="mt-2 text-2xl font-semibold">
                        {config.name}
                      </h3>
                      <p
                        className={`mt-1 text-sm ${growth ? "text-white/65" : "text-[#716d79]"}`}
                      >
                        {config.monthlyPricePence === 0
                          ? ""
                          : `£${(config.monthlyPricePence / 100).toFixed(2)} / month`}
                      </p>
                    </div>
                  </div>
                  <div
                    className={`mt-5 rounded-xl border px-4 py-3 ${growth ? "border-white/15 bg-white/10" : "border-[#eadff0] bg-[#fcf9ff]"}`}
                  >
                    <p className="text-sm font-bold">
                      {creditsForPlan(candidate, "ANNUAL")} credits per year
                    </p>
                    <p
                      className={`mt-1 text-xs ${growth ? "text-white/65" : "text-[#796c83]"}`}
                    >
                      Includes {config.monthlyCredits} bonus credits when billed
                      annually.
                    </p>
                  </div>
                  <p
                    className={`mt-4 text-sm ${growth ? "text-white/75" : "text-[#716d79]"}`}
                  >
                    {config.monthlyCredits} credits each month, or{" "}
                    {creditsForPlan(candidate, "ANNUAL")} credits annually, up
                    to {config.maxBrands}{" "}
                    {config.maxBrands === 1 ? "brand" : "brands"}.
                  </p>
                  {plan === candidate ? (
                    <p
                      className={`mt-5 text-sm font-semibold ${growth ? "text-[#e7c8ff]" : "text-[#643986]"}`}
                    >
                      Current plan
                    </p>
                  ) : (
                    <div className="mt-5 grid gap-2 sm:grid-cols-2">
                      <form
                        action="/api/billing/checkout/subscription"
                        method="post"
                      >
                        <input
                          type="hidden"
                          name="workspaceId"
                          value={context.workspaceId}
                        />
                        <input type="hidden" name="plan" value={candidate} />
                        <input
                          type="hidden"
                          name="billingInterval"
                          value="MONTHLY"
                        />
                        <input
                          type="hidden"
                          name="returnTo"
                          value="/app/settings/billing"
                        />
                        <Button
                          type="submit"
                          className={`w-full ${growth ? "bg-white text-[#291735] hover:bg-[#f4eaff]" : ""}`}
                        >
                          Pay monthly
                        </Button>
                      </form>
                      <form
                        action="/api/billing/checkout/subscription"
                        method="post"
                      >
                        <input
                          type="hidden"
                          name="workspaceId"
                          value={context.workspaceId}
                        />
                        <input type="hidden" name="plan" value={candidate} />
                        <input
                          type="hidden"
                          name="billingInterval"
                          value="ANNUAL"
                        />
                        <input
                          type="hidden"
                          name="returnTo"
                          value="/app/settings/billing"
                        />
                        <Button
                          type="submit"
                          variant="outline"
                          className={`w-full ${growth ? "border-white/30 bg-transparent text-white hover:bg-white/10 hover:text-white" : ""}`}
                        >
                          Save 20% annually
                        </Button>
                      </form>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      )}

      {canManage && (
        <section>
          <div className="mb-4 flex items-center gap-2">
            <CreditCard size={18} className="text-[#7b45a0]" />
            <h2 className="text-xl font-semibold">Buy more credits</h2>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            {Object.entries(CREDIT_PACKS).map(([key, pack]) => (
              <article
                key={key}
                className="rounded-2xl border border-[#e9e6ef] bg-white p-5"
              >
                <p className="text-2xl font-semibold">{pack.credits}</p>
                <p className="text-sm text-[#716d79]">credits</p>
                <p className="mt-3 font-semibold">{pack.priceDisplay}</p>
                <p className="mt-1 text-xs text-[#918c99]">
                  One-time purchase. Never expires.
                </p>
                <form
                  action="/api/billing/checkout/credits"
                  method="post"
                  className="mt-4"
                >
                  <input
                    type="hidden"
                    name="workspaceId"
                    value={context.workspaceId}
                  />
                  <input type="hidden" name="creditPack" value={key} />
                  <Button type="submit" variant="outline">
                    Buy credits
                  </Button>
                </form>
              </article>
            ))}
          </div>
        </section>
      )}

      <section className="rounded-[26px] border border-[#e9e6ef] bg-white p-6">
        <h2 className="text-xl font-semibold">Recent credit activity</h2>
        <div className="mt-4 divide-y divide-[#efedf3]">
          {(transactionsResult.data ?? []).map((transaction) => (
            <div
              key={transaction.id}
              className="flex items-center justify-between gap-4 py-3 text-sm"
            >
              <div>
                <p className="font-medium">
                  {transaction.description ||
                    String(transaction.action ?? transaction.transaction_type)
                      .toLowerCase()
                      .replaceAll("_", " ")}
                </p>
                <p className="mt-0.5 text-xs text-[#918c99]">
                  {new Date(transaction.created_at).toLocaleDateString("en-GB")}
                </p>
              </div>
              <strong
                className={
                  transaction.amount >= 0
                    ? "text-emerald-700"
                    : "text-[#7b45a0]"
                }
              >
                {transaction.amount > 0 ? "+" : ""}
                {transaction.amount}
              </strong>
            </div>
          ))}
          {!transactionsResult.data?.length && (
            <p className="py-5 text-sm text-[#716d79]">
              No credit activity yet.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
