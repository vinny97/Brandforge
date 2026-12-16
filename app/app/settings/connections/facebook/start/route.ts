import { createHash, randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import { getCurrentWorkspace, requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { ComposioSocialConnectionService } from "@/lib/social/composio";
import { getPublicOrigin } from "@/lib/http/public-origin";
import { isPlanKey } from "@/lib/billing/plans";
import { canWorkspaceConnectSocialAccount } from "@/lib/social/connection-limit";
import { ProviderConfigurationError } from "@/lib/domain/errors";

export async function POST(request: NextRequest) {
  const user = await requireUser();
  const returnTo = request.nextUrl.searchParams.get("returnTo");
  const brandId = request.nextUrl.searchParams.get("brandId");
  const planId = request.nextUrl.searchParams.get("planId");
  const requestedWorkspaceId = request.nextUrl.searchParams.get("workspaceId");
  const membership = requestedWorkspaceId
    ? await requireWorkspaceAccess(user.id, requestedWorkspaceId, ["OWNER", "ADMIN"])
    : await getCurrentWorkspace(user.id);
  if (!membership) return NextResponse.redirect(new URL("/app/onboarding", getPublicOrigin(request)), 303);
  await requireWorkspaceAccess(user.id, membership.workspace_id, ["OWNER", "ADMIN"]);

  const admin = createSupabaseAdminClient();
  const [{ data: subscription }, { count: socialAccountCount }] = await Promise.all([
    admin.from("billing_subscriptions").select("plan").eq("workspace_id", membership.workspace_id).maybeSingle(),
    admin.from("social_connections").select("id", { count: "exact", head: true }).eq("workspace_id", membership.workspace_id).eq("status", "ACTIVE"),
  ]);
  const billingPlan = isPlanKey(subscription?.plan) ? subscription.plan : "FREE";
  if (
    !(await canWorkspaceConnectSocialAccount({
      workspaceId: membership.workspace_id,
      userEmail: user.email,
      plan: billingPlan,
      activeCount: socialAccountCount ?? 0,
    }))
  ) {
    return NextResponse.redirect(new URL("/app/settings/billing?limit=social_accounts", getPublicOrigin(request)), 303);
  }

  const state = randomBytes(32).toString("base64url");
  const { data: connection, error } = await admin.from("social_connections").insert({
    workspace_id: membership.workspace_id,
    connected_by_user_id: user.id,
    provider: "FACEBOOK",
    status: "PENDING",
    oauth_state_hash: createHash("sha256").update(state).digest("hex"),
  }).select("id").single();
  if (error) throw error;

  try {
    const callbackUrl = new URL("/app/settings/connections/facebook/callback", getPublicOrigin(request));
    callbackUrl.searchParams.set("state", state);
    if (returnTo === "onboarding" && brandId) {
      callbackUrl.searchParams.set("returnTo", "onboarding");
      callbackUrl.searchParams.set("brandId", brandId);
    }
    if (returnTo === "autopilot" && planId) {
      callbackUrl.searchParams.set("returnTo", "autopilot");
      callbackUrl.searchParams.set("planId", planId);
    }
    const result = await new ComposioSocialConnectionService().createFacebookConnectionLink({
      workspaceId: membership.workspace_id,
      callbackUrl: callbackUrl.toString(),
    });
    await admin.from("social_connections").update({ composio_connected_account_id: result.connectedAccountId }).eq("id", connection.id);
    return NextResponse.redirect(result.redirectUrl, 303);
  } catch (connectionError) {
    await admin.from("social_connections").update({ status: "FAILED" }).eq("id", connection.id);
    const status = connectionError instanceof ProviderConfigurationError ? "configuration" : "failed";
    const target = returnTo === "autopilot" && planId
      ? `/app/autopilot/setup?plan=${encodeURIComponent(planId)}&step=3&facebook=${status}`
      : returnTo === "onboarding" && brandId
        ? `/app/onboarding?brandId=${encodeURIComponent(brandId)}&step=channels&facebook=${status}`
        : `/app/settings?facebook=${status}`;
    return NextResponse.redirect(new URL(target, getPublicOrigin(request)), 303);
  }
}
