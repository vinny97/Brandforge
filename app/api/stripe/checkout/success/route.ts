import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { getStripeClient, syncCheckoutSession } from "@/lib/billing/stripe";
import { safeBillingReturnPath } from "@/lib/billing/policies";
import { getPublicOrigin } from "@/lib/http/public-origin";

export const runtime = "nodejs";

async function syncCompletedCheckoutWithRetry(
  session: Parameters<typeof syncCheckoutSession>[0],
) {
  // Stripe can deliver the subscription and invoice webhooks while the
  // customer is returning from Checkout. Retry a transient database conflict
  // before sending a paid customer to the processing screen.
  const delays = [0, 500, 1_000, 2_000, 3_000];
  for (const [attempt, delay] of delays.entries()) {
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
    try {
      await syncCheckoutSession(session);
      return;
    } catch (error) {
      if (attempt === delays.length - 1) throw error;
    }
  }
}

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
    await syncCompletedCheckoutWithRetry(session);

    // Conversion onboarding: a paid customer can enter the app immediately.
    const { createSupabaseAdminClient } = await import("@/lib/supabase/admin");
    const admin = createSupabaseAdminClient();
    const { data: onboarding } = await admin
      .from("workspace_onboarding")
      .select("brand_id,status")
      .eq("workspace_id", workspaceId)
      .maybeSingle();

    const destination = returnTo;
    const brandId = onboarding?.brand_id;
    if (brandId) {
      await admin
        .from("workspace_onboarding")
        .update({
          status: "CORE_COMPLETE",
          core_completed_at: new Date().toISOString(),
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
      error:
        error instanceof Error
          ? error.message
          : error && typeof error === "object"
            ? JSON.stringify(error)
            : String(error),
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
