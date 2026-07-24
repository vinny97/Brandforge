import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import {
  getCurrentWorkspace,
  requireWorkspaceAccess,
} from "@/lib/auth/workspace-access";
import {
  createOrGetStripeCustomer,
  getStripeClient,
  getWorkspaceBilling,
} from "@/lib/billing/stripe";
import { requireStripeEnvironment } from "@/lib/billing/config";
import {
  billingStatusAllowsAccess,
  safeBillingReturnPath,
} from "@/lib/billing/policies";
import { assertSameOrigin } from "@/lib/billing/request-security";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const user = await requireUser();
  try {
    assertSameOrigin(request);
    const formData = await request.formData();
    const requestedWorkspaceId = String(formData.get("workspaceId") ?? "");
    const returnTo = safeBillingReturnPath(
      String(formData.get("returnTo") ?? ""),
    );
    const membership = requestedWorkspaceId
      ? await requireWorkspaceAccess(user.id, requestedWorkspaceId, [
          "OWNER",
          "ADMIN",
        ])
      : await getCurrentWorkspace(user.id);

    if (
      !membership ||
      !["OWNER", "ADMIN"].includes(String(membership.role))
    ) {
      return NextResponse.json({ error: "Workspace access denied." }, {
        status: 403,
      });
    }

    const billing = await getWorkspaceBilling(membership.workspace_id);
    if (billingStatusAllowsAccess(billing?.status)) {
      return NextResponse.redirect(
        new URL("/app/settings/account?billing=already_active", request.url),
        303,
      );
    }

    const environment = requireStripeEnvironment();
    const customerId = await createOrGetStripeCustomer({
      workspaceId: membership.workspace_id,
      userId: user.id,
      email: user.email ?? "",
      name:
        typeof user.user_metadata?.display_name === "string"
          ? user.user_metadata.display_name
          : null,
    });
    const successUrl = new URL("/api/stripe/checkout/success", request.url);
    successUrl.searchParams.set("return_to", returnTo);
    const successUrlWithSession = `${successUrl.toString()}&session_id={CHECKOUT_SESSION_ID}`;
    const cancelUrl = new URL("/billing/start", request.url);
    cancelUrl.searchParams.set("workspaceId", membership.workspace_id);
    cancelUrl.searchParams.set("returnTo", returnTo);
    cancelUrl.searchParams.set("billing", "cancelled");

    const session = await getStripeClient().checkout.sessions.create(
      {
        mode: "subscription",
        customer: customerId,
        client_reference_id: membership.workspace_id,
        line_items: [{ price: environment.STRIPE_PRICE_ID, quantity: 1 }],
        payment_method_collection: "always",
        success_url: successUrlWithSession,
        cancel_url: cancelUrl.toString(),
        subscription_data: {
          trial_period_days: environment.STRIPE_TRIAL_DAYS,
          trial_settings: {
            end_behavior: { missing_payment_method: "cancel" },
          },
          metadata: {
            workspace_id: membership.workspace_id,
            owner_user_id: user.id,
          },
        },
        metadata: {
          workspace_id: membership.workspace_id,
          owner_user_id: user.id,
        },
      },
      {
        idempotencyKey: `brandforge-checkout-${membership.workspace_id}-${Math.floor(Date.now() / 60_000)}`,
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
      new URL("/billing/start?billing=unavailable", request.url),
      303,
    );
  }
}
