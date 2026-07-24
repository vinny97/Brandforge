import { CreditCard, ShieldCheck } from "lucide-react";
import { requireUser } from "@/lib/auth/require-user";
import { getCurrentWorkspace } from "@/lib/auth/workspace-access";
import {
  getBillingPresentation,
  getWorkspaceBilling,
} from "@/lib/billing/stripe";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default async function AccountSettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ billing?: string }>;
}) {
  const user = await requireUser();
  const membership = await getCurrentWorkspace(user.id);
  const billing = membership
    ? await getWorkspaceBilling(membership.workspace_id)
    : null;
  const presentation = getBillingPresentation();
  const params = await searchParams;

  return (
    <div>
      <p className="eyebrow mb-3">Account</p>
      <h1 className="text-4xl font-semibold tracking-[-.05em]">Your account</h1>
      {params.billing === "success" && (
        <p
          role="status"
          className="mt-6 rounded-2xl border border-[#d7e8db] bg-[#eff8f1] px-5 py-4 text-sm text-[#265f39]"
        >
          Your Stripe subscription is ready.
        </p>
      )}
      {params.billing === "portal_error" && (
        <p
          role="alert"
          className="mt-6 rounded-2xl border border-[#f0cbc1] bg-[#fff1ed] px-5 py-4 text-sm text-[#9f3219]"
        >
          The billing portal could not be opened. Please try again.
        </p>
      )}

      <div className="mt-8 grid gap-6 xl:grid-cols-2">
        <Card className="p-6">
          <p className="text-xs font-bold uppercase tracking-wider text-[#8a867e]">
            Email
          </p>
          <p className="mt-2 font-semibold">{user.email}</p>
          <p className="mt-4 text-sm text-[#6c6962]">
            Password reset and email verification are managed securely by
            Supabase Auth.
          </p>
        </Card>

        <Card className="p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#8a867e]">
                Billing
              </p>
              <h2 className="mt-2 text-2xl font-semibold tracking-[-.04em]">
                {presentation.planName}
              </h2>
            </div>
            <CreditCard className="text-[#ff5c35]" />
          </div>
          <p className="mt-3 text-sm text-[#6c6962]">
            {billing?.status === "trialing"
              ? `Free trial${billing.trial_ends_at ? ` until ${new Date(billing.trial_ends_at).toLocaleDateString("en-GB")}` : ""}`
              : billing?.status === "active"
                ? `Active · ${presentation.priceDisplay}`
                : billing?.status
                  ? `Status: ${String(billing.status).replaceAll("_", " ")}`
                  : "No Stripe subscription is connected."}
          </p>
          {billing?.cancel_at_period_end && (
            <p className="mt-3 rounded-xl bg-[#fff8e7] px-4 py-3 text-sm text-[#795b18]">
              Your plan will cancel at the end of the current billing period.
            </p>
          )}
          <div className="mt-5 flex items-center gap-2 text-xs text-[#77736b]">
            <ShieldCheck size={15} className="text-[#ff5c35]" />
            Card and invoice details are managed securely by Stripe.
          </div>
          {membership && billing?.stripe_customer_id && (
            <form action="/api/stripe/portal" method="post" className="mt-5">
              <input
                type="hidden"
                name="workspaceId"
                value={membership.workspace_id}
              />
              <Button type="submit" variant="outline">
                Manage plan and invoices
              </Button>
            </form>
          )}
        </Card>
      </div>
    </div>
  );
}
