import { createHash, randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import {
  getCurrentWorkspace,
  requireWorkspaceAccess,
} from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { ComposioSocialConnectionService } from "@/lib/social/composio";
import {
  createZernioTikTokConnectUrl,
  ensureZernioProfileForWorkspace,
  isZernioTikTokEnabled,
} from "@/lib/social/zernio";
import { getPublicOrigin } from "@/lib/http/public-origin";
import { isPlanKey } from "@/lib/billing/plans";
import { canWorkspaceConnectSocialAccount } from "@/lib/social/connection-limit";
import { ProviderConfigurationError } from "@/lib/domain/errors";

export async function POST(request: NextRequest) {
  const user = await requireUser();
  const onboardingReturn =
    request.nextUrl.searchParams.get("returnTo") === "onboarding";
  const onboardingBrandId = request.nextUrl.searchParams.get("brandId");
  const autopilotReturn =
    request.nextUrl.searchParams.get("returnTo") === "autopilot";
  const autopilotPlanId = request.nextUrl.searchParams.get("planId");
  const requestedWorkspaceId = request.nextUrl.searchParams.get("workspaceId");
  const membership = requestedWorkspaceId
    ? await requireWorkspaceAccess(user.id, requestedWorkspaceId, [
        "OWNER",
        "ADMIN",
      ])
    : await getCurrentWorkspace(user.id);
  if (!membership)
    return NextResponse.redirect(
      new URL("/app/onboarding", getPublicOrigin(request)),
      303,
    );
  await requireWorkspaceAccess(user.id, membership.workspace_id, [
    "OWNER",
    "ADMIN",
  ]);

  const admin = createSupabaseAdminClient();
  const [{ data: subscription }, { count: socialAccountCount }, { data: brand }] =
    await Promise.all([
      admin
        .from("billing_subscriptions")
        .select("plan")
        .eq("workspace_id", membership.workspace_id)
        .maybeSingle(),
      admin
        .from("social_connections")
        .select("id", { count: "exact", head: true })
        .eq("workspace_id", membership.workspace_id)
        .eq("status", "ACTIVE"),
      admin
        .from("brands")
        .select("name")
        .eq("workspace_id", membership.workspace_id)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);
  const plan = isPlanKey(subscription?.plan) ? subscription.plan : "FREE";
  if (
    !(await canWorkspaceConnectSocialAccount({
      workspaceId: membership.workspace_id,
      userEmail: user.email,
      plan,
      activeCount: socialAccountCount ?? 0,
    }))
  ) {
    return NextResponse.redirect(
      new URL(
        "/app/settings/billing?limit=social_accounts",
        getPublicOrigin(request),
      ),
      303,
    );
  }

  const state = randomBytes(32).toString("base64url");
  const stateHash = createHash("sha256").update(state).digest("hex");
  const { data: connection, error } = await admin
    .from("social_connections")
    .insert({
      workspace_id: membership.workspace_id,
      connected_by_user_id: user.id,
      provider: "TIKTOK",
      status: "PENDING",
      oauth_state_hash: stateHash,
    })
    .select("id")
    .single();
  if (error) throw error;

  try {
    const callbackUrl = new URL(
      "/app/settings/connections/tiktok/callback",
      getPublicOrigin(request),
    );
    callbackUrl.searchParams.set("state", state);
    if (onboardingReturn && onboardingBrandId) {
      callbackUrl.searchParams.set("returnTo", "onboarding");
      callbackUrl.searchParams.set("brandId", onboardingBrandId);
    }
    if (autopilotReturn && autopilotPlanId) {
      callbackUrl.searchParams.set("returnTo", "autopilot");
      callbackUrl.searchParams.set("planId", autopilotPlanId);
    }

    if (isZernioTikTokEnabled()) {
      const profileId = await ensureZernioProfileForWorkspace({
        workspaceId: membership.workspace_id,
        brandLabel: brand?.name,
      });
      const { authUrl } = await createZernioTikTokConnectUrl({
        profileId,
        redirectUrl: callbackUrl.toString(),
      });
      await admin
        .from("social_connections")
        .update({
          metadata: {
            integration: "zernio",
            zernioProfileId: profileId,
          },
        })
        .eq("id", connection.id);
      return NextResponse.redirect(authUrl, 303);
    }

    const result =
      await new ComposioSocialConnectionService().createTikTokConnectionLink({
        workspaceId: membership.workspace_id,
        callbackUrl: callbackUrl.toString(),
      });
    await admin
      .from("social_connections")
      .update({
        composio_connected_account_id: result.connectedAccountId,
        metadata: { integration: "composio" },
      })
      .eq("id", connection.id);
    return NextResponse.redirect(result.redirectUrl, 303);
  } catch (oauthError) {
    console.error("TikTok OAuth link creation failed", {
      connectionId: connection.id,
      oauthError,
    });
    await admin
      .from("social_connections")
      .update({ status: "FAILED" })
      .eq("id", connection.id);
    const status =
      oauthError instanceof ProviderConfigurationError
        ? "configuration"
        : "failed";
    const path =
      autopilotReturn && autopilotPlanId
        ? `/app/autopilot/setup?plan=${encodeURIComponent(autopilotPlanId)}&step=3&tiktok=${status}`
        : onboardingReturn && onboardingBrandId
          ? `/app/onboarding?brandId=${encodeURIComponent(onboardingBrandId)}&step=channels&tiktok=${status}`
          : `/app/settings?tiktok=${status}`;
    return NextResponse.redirect(new URL(path, getPublicOrigin(request)), 303);
  }
}
