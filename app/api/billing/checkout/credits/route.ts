import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { assertSameOrigin } from "@/lib/billing/request-security";
import {
  createOrGetStripeCustomer,
  getStripeClient,
} from "@/lib/billing/stripe";
import { CREDIT_PACKS, isCreditPackKey } from "@/lib/billing/credit-packs";
import { stripePriceForCreditPack } from "@/lib/billing/config";
import { getPublicOrigin } from "@/lib/http/public-origin";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const user = await requireUser();
  const publicOrigin = getPublicOrigin(request);
  try {
    assertSameOrigin(request);
    const formData = await request.formData();
    const workspaceId = String(formData.get("workspaceId") ?? "");
    const pack = String(formData.get("creditPack") ?? "");
    if (!isCreditPackKey(pack))
      return NextResponse.json(
        { error: "Invalid credit pack." },
        {
          status: 400,
        },
      );
    await requireWorkspaceAccess(user.id, workspaceId, ["OWNER", "ADMIN"]);
    const customerId = await createOrGetStripeCustomer({
      workspaceId,
      userId: user.id,
      email: user.email ?? "",
      name:
        typeof user.user_metadata?.display_name === "string"
          ? user.user_metadata.display_name
          : null,
    });
    const successUrl = new URL("/app/settings/billing", publicOrigin);
    successUrl.searchParams.set("checkout", "credits_success");
    const cancelUrl = new URL("/app/settings/billing", publicOrigin);
    cancelUrl.searchParams.set("checkout", "cancelled");
    const session = await getStripeClient().checkout.sessions.create(
      {
        mode: "payment",
        customer: customerId,
        client_reference_id: workspaceId,
        line_items: [{ price: stripePriceForCreditPack(pack), quantity: 1 }],
        success_url: successUrl.toString(),
        cancel_url: cancelUrl.toString(),
        metadata: {
          workspace_id: workspaceId,
          owner_user_id: user.id,
          purchase_type: "CREDIT_TOP_UP",
          credit_pack: pack,
          credit_amount: String(CREDIT_PACKS[pack].credits),
        },
        integration_identifier: "brandforge_checkout_kqmtzvra",
      },
      {
        idempotencyKey: `brandforge-credits-${workspaceId}-${pack}-${Math.floor(Date.now() / 60_000)}`,
      },
    );
    if (!session.url)
      throw new Error("Stripe Checkout did not return a redirect URL.");
    return NextResponse.redirect(session.url, 303);
  } catch (error) {
    console.error("Stripe credit Checkout session creation failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.redirect(
      new URL("/app/settings/billing?checkout=unavailable", publicOrigin),
      303,
    );
  }
}
