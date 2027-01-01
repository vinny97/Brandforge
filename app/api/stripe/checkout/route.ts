import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import {
  getCurrentWorkspace,
  requireWorkspaceAccess,
} from "@/lib/auth/workspace-access";
import {
  createOrGetStripeCustomer,
  getAnnualStripePrice,
  getStripeClient,
  getWorkspaceBilling,
  syncStripeSubscription,
} from "@/lib/billing/stripe";
import { planForStripePrice, stripePriceForPlan } from "@/lib/billing/config";
import {
  BILLING_TRIAL_DAYS,
  safeBillingReturnPath,
} from "@/lib/billing/policies";
import { assertSameOrigin } from "@/lib/billing/request-security";
import { paidPlan, PLAN_CONFIG } from "@/lib/billing/plans";
import { isBillingInterval } from "@/lib/billing/plans";
import { getPublicOrigin } from "@/lib/http/public-origin";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const user = await requireUser();
  const publicOrigin = getPublicOrigin(request);
  try {
    assertSameOrigin(request);
    const formData = await request.formData();
    const requestedWorkspaceId = String(formData.get("workspaceId") ?? "");
    const returnTo = safeBillingReturnPath(
      String(formData.get("returnTo") ?? ""),
    );
    const requestedPlan = String(formData.get("plan") ?? "STARTER");
    const requestedInterval = String(
      formData.get("billingInterval") ?? "MONTHLY",
    );
    if (!paidPlan(requestedPlan)) {
      return NextResponse.json(
        { error: "Invalid subscription plan." },
        {
          status: 400,
        },
      );
    }
    if (!isBillingInterval(requestedInterval)) {
      return NextResponse.json(
        { error: "Invalid billing interval." },
        { status: 400 },
      );
    }
    const membership = requestedWorkspaceId
      ? await requireWorkspaceAccess(user.id, requestedWorkspaceId, [
          "OWNER",
          "ADMIN",
        ])
      : await getCurrentWorkspace(user.id);

    if (!membership || !["OWNER", "ADMIN"].includes(String(membership.role))) {
      return NextResponse.json(
        { error: "Workspace access denied." },
        {
          status: 403,
        },
      );
    }

    const billing = await getWorkspaceBilling(membership.workspace_id);
    if (
      billing?.status === "active" &&
      billing.stripe_subscription_id &&
      billing.stripe_price_id
    ) {
      const currentPlan = planForStripePrice(billing.stripe_price_id);
      const currentInterval =
        billing.billing_interval === "ANNUAL" ? "ANNUAL" : "MONTHLY";
      if (
        currentPlan === requestedPlan &&
        currentInterval === requestedInterval
      ) {
        return NextResponse.redirect(
          new URL(
            "/app/settings/billing?checkout=already_active",
            publicOrigin,
          ),
          303,
        );
      }
      if (
        currentPlan &&
        PLAN_CONFIG[requestedPlan].monthlyPricePence <
          PLAN_CONFIG[currentPlan].monthlyPricePence
      ) {
        return NextResponse.redirect(
          new URL(
            "/app/settings/billing?checkout=downgrade_in_portal",
            publicOrigin,
          ),
          303,
        );
      }
      const existing = await getStripeClient().subscriptions.retrieve(
        billing.stripe_subscription_id,
      );
      const item = existing.items.data[0];
      if (!item) throw new Error("The current subscription has no price item.");
      const priceId =
        requestedInterval === "ANNUAL"
          ? await getAnnualStripePrice(requestedPlan)
          : stripePriceForPlan(requestedPlan);
      const updated = await getStripeClient().subscriptions.update(
        existing.id,
        {
          items: [{ id: item.id, price: priceId }],
          proration_behavior: "create_prorations",
          metadata: {
            workspace_id: membership.workspace_id,
            owner_user_id: user.id,
            plan: requestedPlan,
            billing_interval: requestedInterval,
          },
        },
      );
      await syncStripeSubscription(updated);
      return NextResponse.redirect(
        new URL("/app/settings/billing?checkout=plan_updated", publicOrigin),
        303,
      );
    }

    if (billing?.status === "trialing") {
      return NextResponse.redirect(
        new URL("/app/settings/account?billing=already_active", publicOrigin),
        303,
      );
    }

    const customerId = await createOrGetStripeCustomer({
      workspaceId: membership.workspace_id,
      userId: user.id,
      email: user.email ?? "",
      name:
        typeof user.user_metadata?.display_name === "string"
          ? user.user_metadata.display_name
          : null,
    });
    const priceId =
      requestedInterval === "ANNUAL"
        ? await getAnnualStripePrice(requestedPlan)
        : stripePriceForPlan(requestedPlan);
    const successUrl = new URL("/api/stripe/checkout/success", publicOrigin);
    successUrl.searchParams.set("return_to", returnTo);
    const successUrlWithSession = `${successUrl.toString()}&session_id={CHECKOUT_SESSION_ID}`;
    const cancelUrl = new URL("/app/subscribe", publicOrigin);
    cancelUrl.searchParams.set("checkout", "cancelled");
    cancelUrl.searchParams.set("returnTo", returnTo);

    const session = await getStripeClient().checkout.sessions.create(
      {
        mode: "subscription",
        customer: customerId,
        client_reference_id: membership.workspace_id,
        line_items: [{ price: priceId, quantity: 1 }],
        automatic_tax: { enabled: true },
        billing_address_collection: "required",
        // Paid plans bill immediately; BrandForge never provides an unrestricted
        // free workspace or free trial period.
        payment_method_collection: "always",
        success_url: successUrlWithSession,
        cancel_url: cancelUrl.toString(),
        subscription_data: {
          ...(BILLING_TRIAL_DAYS > 0
            ? { trial_period_days: BILLING_TRIAL_DAYS }
            : {}),
          metadata: {
            workspace_id: membership.workspace_id,
            owner_user_id: user.id,
            plan: requestedPlan,
            billing_interval: requestedInterval,
          },
        },
        metadata: {
          workspace_id: membership.workspace_id,
          owner_user_id: user.id,
          plan: requestedPlan,
          billing_interval: requestedInterval,
          purchase_type: "SUBSCRIPTION",
        },
        integration_identifier: "brandforge_checkout_kqmtzvra",
      },
      {
        idempotencyKey: `brandforge-checkout-${membership.workspace_id}-${requestedPlan}-${requestedInterval}-${Math.floor(Date.now() / 60_000)}`,
      },
    );

    if (!session.url) {
      throw new Error("Stripe Checkout did not return a redirect URL.");
    }
    return NextResponse.redirect(session.url, 303);
  } catch (error) {
    console.error("Stripe Checkout session creation failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.redirect(
      new URL("/app/subscribe?checkout=unavailable", publicOrigin),
      303,
    );
  }
}
