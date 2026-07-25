import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { getStripeClient, syncCheckoutSession } from "@/lib/billing/stripe";
import { safeBillingReturnPath } from "@/lib/billing/policies";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const user = await requireUser();
  const sessionId = request.nextUrl.searchParams.get("session_id");
  const returnTo = safeBillingReturnPath(
    request.nextUrl.searchParams.get("return_to"),
  );
  if (!sessionId?.startsWith("cs_")) {
    return NextResponse.redirect(
      new URL("/app/settings/billing?checkout=invalid", request.url),
    );
  }

  try {
    const session = await getStripeClient().checkout.sessions.retrieve(
      sessionId,
      { expand: ["subscription"] },
    );
    const workspaceId =
      session.client_reference_id || session.metadata?.workspace_id;
    if (!workspaceId || session.metadata?.owner_user_id !== user.id) {
      return NextResponse.json(
        { error: "Checkout session access denied." },
        {
          status: 403,
        },
      );
    }
    await requireWorkspaceAccess(user.id, workspaceId, ["OWNER", "ADMIN"]);
    await syncCheckoutSession(session);
    return NextResponse.redirect(
      new URL(
        `${returnTo}${returnTo.includes("?") ? "&" : "?"}checkout=subscription_success`,
        request.url,
      ),
      303,
    );
  } catch (error) {
    console.error("Stripe Checkout completion failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.redirect(
      new URL(
        `/app/settings/billing?checkout=processing&returnTo=${encodeURIComponent(returnTo)}`,
        request.url,
      ),
      303,
    );
  }
}
