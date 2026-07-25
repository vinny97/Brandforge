import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import {
  getCurrentWorkspace,
  requireWorkspaceAccess,
} from "@/lib/auth/workspace-access";
import { getWorkspaceBilling } from "@/lib/billing/stripe";
import { getWorkspaceCreditBalance } from "@/lib/billing/credits";
import {
  entitlementsForPlan,
  isPlanKey,
  type PlanKey,
} from "@/lib/billing/plans";

export async function GET(request: NextRequest) {
  const user = await requireUser();
  const requestedWorkspaceId = request.nextUrl.searchParams.get("workspaceId");
  const membership = requestedWorkspaceId
    ? await requireWorkspaceAccess(user.id, requestedWorkspaceId)
    : await getCurrentWorkspace(user.id);
  if (!membership)
    return NextResponse.json({ error: "No workspace found." }, { status: 404 });
  const workspaceId = membership.workspace_id;
  const [subscription, credits] = await Promise.all([
    getWorkspaceBilling(workspaceId),
    getWorkspaceCreditBalance(workspaceId),
  ]);
  const plan: PlanKey = isPlanKey(subscription?.plan)
    ? subscription.plan
    : "FREE";
  return NextResponse.json({
    plan,
    subscriptionStatus: subscription?.status ?? "not_started",
    monthlyCreditsRemaining: credits.monthly_credits_remaining,
    purchasedCreditsRemaining: credits.purchased_credits_remaining,
    totalCreditsRemaining:
      credits.monthly_credits_remaining + credits.purchased_credits_remaining,
    monthlyCreditsAllowance: credits.monthly_credits_allowance,
    billingPeriodStart: credits.billing_period_start,
    billingPeriodEnd: credits.billing_period_end,
    cancelAtPeriodEnd: subscription?.cancel_at_period_end ?? false,
    entitlements: entitlementsForPlan(plan),
  });
}
