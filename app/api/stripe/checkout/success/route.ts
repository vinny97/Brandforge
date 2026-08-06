import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { getStripeClient, syncCheckoutSession } from "@/lib/billing/stripe";
import { safeBillingReturnPath } from "@/lib/billing/policies";
import { getPublicOrigin } from "@/lib/http/public-origin";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const user = await requireUser();
  const publicOrigin = getPublicOrigin(request);
  const sessionId = request.nextUrl.searchParams.get("session_id");
  const returnTo = safeBillingReturnPath(
    request.nextUrl.searchParams.get("return_to"),
  );
  if (!sessionId?.startsWith("cs_")) {
    return NextResponse.redirect(
      new URL("/app/settings/billing?checkout=invalid", publicOrigin),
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

    // Conversion onboarding: after pay, land on channels (not dashboard).
    const { createSupabaseAdminClient } = await import(
      "@/lib/supabase/admin"
    );
    const admin = createSupabaseAdminClient();
    const { data: onboarding } = await admin
      .from("workspace_onboarding")
      .select("brand_id,status")
      .eq("workspace_id", workspaceId)
      .maybeSingle();

    let destination = returnTo;
    const brandId = onboarding?.brand_id;
    if (brandId) {
      await admin
        .from("workspace_onboarding")
        .update({
          status: "SUBSCRIPTION_ACTIVE",
          brand_id: brandId,
        })
        .eq("workspace_id", workspaceId)
        .in("status", [
          "AWAITING_UPGRADE",
          "PREVIEW_READY",
          "GENERATING_PREVIEW_POSTS",
          "REVIEW_REQUIRED",
          "PROFILE_CONFIRMED",
          "SUBSCRIPTION_ACTIVE",
        ]);

      // Prefer explicit onboarding channels return; rewrite bare /app returns.
      if (
        !returnTo.includes("step=channels") &&
        (returnTo === "/app" ||
          returnTo.startsWith("/app?") ||
          returnTo.includes("welcome=ready"))
      ) {
        destination = `/app/onboarding?brandId=${encodeURIComponent(brandId)}&step=channels`;
      }
    }

    return NextResponse.redirect(
      new URL(
        `${destination}${destination.includes("?") ? "&" : "?"}checkout=subscription_success`,
        publicOrigin,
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
        publicOrigin,
      ),
      303,
    );
  }
}
