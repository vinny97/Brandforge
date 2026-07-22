import { createHash, randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import {
  getCurrentWorkspace,
  requireWorkspaceAccess,
} from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { ComposioSocialConnectionService } from "@/lib/social/composio";
import { getPublicOrigin } from "@/lib/http/public-origin";

export async function POST(request: NextRequest) {
  const user = await requireUser();
  const membership = await getCurrentWorkspace(user.id);
  if (!membership)
    return NextResponse.redirect(
      new URL("/app/onboarding", getPublicOrigin(request)),
      303,
    );
  await requireWorkspaceAccess(user.id, membership.workspace_id, [
    "OWNER",
    "ADMIN",
  ]);

  const state = randomBytes(32).toString("base64url");
  const stateHash = createHash("sha256").update(state).digest("hex");
  const admin = createSupabaseAdminClient();
  const { data: connection, error } = await admin
    .from("social_connections")
    .insert({
      workspace_id: membership.workspace_id,
      connected_by_user_id: user.id,
      provider: "INSTAGRAM",
      status: "PENDING",
      oauth_state_hash: stateHash,
    })
    .select("id")
    .single();
  if (error) throw error;

  try {
    const callbackUrl = new URL(
      "/app/settings/connections/instagram/callback",
      getPublicOrigin(request),
    );
    callbackUrl.searchParams.set("state", state);
    const result =
      await new ComposioSocialConnectionService().createInstagramConnectionLink(
        {
          workspaceId: membership.workspace_id,
          callbackUrl: callbackUrl.toString(),
        },
      );
    await admin
      .from("social_connections")
      .update({ composio_connected_account_id: result.connectedAccountId })
      .eq("id", connection.id);
    return NextResponse.redirect(result.redirectUrl, 303);
  } catch (oauthError) {
    console.error("Instagram OAuth link creation failed", {
      connectionId: connection.id,
      oauthError,
    });
    await admin
      .from("social_connections")
      .update({ status: "FAILED" })
      .eq("id", connection.id);
    return NextResponse.redirect(
      new URL("/app/settings?instagram=failed", getPublicOrigin(request)),
      303,
    );
  }
}
