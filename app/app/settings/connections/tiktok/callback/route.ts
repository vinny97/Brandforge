import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { ComposioSocialConnectionService } from "@/lib/social/composio";
import {
  connectionUsesZernio,
  findZernioTikTokAccount,
  zernioProfileIdFromMetadata,
} from "@/lib/social/zernio";
import { getPublicOrigin } from "@/lib/http/public-origin";

export async function GET(request: NextRequest) {
  const user = await requireUser();
  const onboardingReturn =
    request.nextUrl.searchParams.get("returnTo") === "onboarding";
  const onboardingBrandId = request.nextUrl.searchParams.get("brandId");
  const autopilotReturn =
    request.nextUrl.searchParams.get("returnTo") === "autopilot";
  const autopilotPlanId = request.nextUrl.searchParams.get("planId");
  const resultPath = (status: string) =>
    autopilotReturn && autopilotPlanId
      ? `/app/autopilot/setup?plan=${encodeURIComponent(autopilotPlanId)}&step=3&tiktok=${encodeURIComponent(status)}`
      : onboardingReturn && onboardingBrandId
        ? `/app/onboarding?brandId=${encodeURIComponent(onboardingBrandId)}&step=channels&tiktok=${encodeURIComponent(status)}`
        : `/app/settings?tiktok=${encodeURIComponent(status)}`;
  const state = request.nextUrl.searchParams.get("state");
  if (!state || state.length > 100)
    return NextResponse.redirect(
      new URL(resultPath("invalid"), getPublicOrigin(request)),
    );
  const stateHash = createHash("sha256").update(state).digest("hex");
  const admin = createSupabaseAdminClient();
  const { data: connection } = await admin
    .from("social_connections")
    .select(
      "id, workspace_id, connected_by_user_id, composio_connected_account_id, oauth_state_hash, metadata",
    )
    .eq("oauth_state_hash", stateHash)
    .eq("connected_by_user_id", user.id)
    .eq("provider", "TIKTOK")
    .maybeSingle();
  if (
    !connection ||
    !timingSafeEqual(
      Buffer.from(connection.oauth_state_hash),
      Buffer.from(stateHash),
    )
  ) {
    return NextResponse.redirect(
      new URL(resultPath("invalid"), getPublicOrigin(request)),
    );
  }
  await requireWorkspaceAccess(user.id, connection.workspace_id, [
    "OWNER",
    "ADMIN",
  ]);

  try {
    if (connectionUsesZernio(connection.metadata)) {
      const profileId =
        zernioProfileIdFromMetadata(connection.metadata) ??
        request.nextUrl.searchParams.get("profileId") ??
        undefined;
      if (!profileId) {
        await admin
          .from("social_connections")
          .update({ status: "FAILED" })
          .eq("id", connection.id);
        return NextResponse.redirect(
          new URL(resultPath("failed"), getPublicOrigin(request)),
        );
      }

      // Zernio finishes OAuth then redirects here. Resolve the connected account
      // from the workspace profile rather than trusting only query params.
      const account = await findZernioTikTokAccount(profileId);
      if (!account?._id) {
        await admin
          .from("social_connections")
          .update({ status: "FAILED" })
          .eq("id", connection.id);
        return NextResponse.redirect(
          new URL(resultPath("failed"), getPublicOrigin(request)),
        );
      }

      const accountName =
        account.username || account.displayName || account.name || "TikTok";
      await admin
        .from("social_connections")
        .update({
          status: "ACTIVE",
          composio_connected_account_id: account._id,
          account_external_id: account._id,
          account_name: accountName,
          metadata: {
            integration: "zernio",
            zernioProfileId: profileId,
            zernioAccountId: account._id,
            platform: "tiktok",
            username: account.username,
            profileImageUrl: account.avatarUrl,
          },
          last_verified_at: new Date().toISOString(),
        })
        .eq("id", connection.id);
      return NextResponse.redirect(
        new URL(resultPath("active"), getPublicOrigin(request)),
      );
    }

    if (!connection.composio_connected_account_id) {
      return NextResponse.redirect(
        new URL(resultPath("failed"), getPublicOrigin(request)),
      );
    }
    const verified =
      await new ComposioSocialConnectionService().verifyTikTokConnection({
        workspaceId: connection.workspace_id,
        connectedAccountId: connection.composio_connected_account_id,
      });
    await admin
      .from("social_connections")
      .update({
        status: verified.status,
        account_external_id:
          verified.status === "ACTIVE" ? verified.accountExternalId : null,
        account_name:
          verified.status === "ACTIVE" ? verified.accountName : null,
        metadata:
          verified.status === "ACTIVE"
            ? { integration: "composio", ...(verified.metadata ?? {}) }
            : {},
        last_verified_at: new Date().toISOString(),
      })
      .eq("id", connection.id);
    return NextResponse.redirect(
      new URL(
        resultPath(verified.status.toLowerCase()),
        getPublicOrigin(request),
      ),
    );
  } catch (verificationError) {
    console.error("TikTok connection verification failed", {
      connectionId: connection.id,
      verificationError,
    });
    await admin
      .from("social_connections")
      .update({ status: "FAILED" })
      .eq("id", connection.id);
    return NextResponse.redirect(
      new URL(resultPath("failed"), getPublicOrigin(request)),
    );
  }
}
