import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import {
  getCurrentWorkspace,
  requireWorkspaceAccess,
} from "@/lib/auth/workspace-access";
import { getStripeClient, getWorkspaceBilling } from "@/lib/billing/stripe";
import { assertSameOrigin } from "@/lib/billing/request-security";
import { getPublicOrigin } from "@/lib/http/public-origin";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const user = await requireUser();
  const publicOrigin = getPublicOrigin(request);
  try {
    assertSameOrigin(request);
    const formData = await request.formData();
    const requestedWorkspaceId = String(formData.get("workspaceId") ?? "");
    const membership = requestedWorkspaceId
      ? await requireWorkspaceAccess(user.id, requestedWorkspaceId, [
          "OWNER",
          "ADMIN",
        ])
      : await getCurrentWorkspace(user.id);
    if (!membership) {
      return NextResponse.json(
        { error: "Workspace not found." },
        { status: 404 },
      );
    }
    const billing = await getWorkspaceBilling(membership.workspace_id);
    if (!billing?.stripe_customer_id) {
      return NextResponse.redirect(
        new URL(
          `/app/settings/billing?workspaceId=${membership.workspace_id}`,
          publicOrigin,
        ),
        303,
      );
    }
    const portal = await getStripeClient().billingPortal.sessions.create({
      customer: billing.stripe_customer_id,
      return_url: new URL("/app/settings/billing", publicOrigin).toString(),
    });
    return NextResponse.redirect(portal.url, 303);
  } catch (error) {
    console.error("Stripe customer portal creation failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.redirect(
      new URL("/app/settings/billing?checkout=portal_error", publicOrigin),
      303,
    );
  }
}
