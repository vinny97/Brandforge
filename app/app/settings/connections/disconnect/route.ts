import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { assertSameOrigin } from "@/lib/billing/request-security";
import { getPublicOrigin } from "@/lib/http/public-origin";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  disconnectComposioSocialAccount,
  type DisconnectableSocialProvider,
} from "@/lib/social/composio";
import {
  connectionUsesZernio,
  deleteZernioAccount,
} from "@/lib/social/zernio";

const providerMap: Record<string, DisconnectableSocialProvider> = {
  INSTAGRAM: "instagram",
  TIKTOK: "tiktok",
  TWITTER: "twitter",
  YOUTUBE: "youtube",
  LINKEDIN: "linkedin",
  FACEBOOK: "facebook",
};

export async function POST(request: NextRequest) {
  const user = await requireUser();
  const publicOrigin = getPublicOrigin(request);
  try {
    assertSameOrigin(request);
    const formData = await request.formData();
    const workspaceId = String(formData.get("workspaceId") ?? "");
    const connectionId = String(formData.get("connectionId") ?? "");
    if (!workspaceId || !connectionId) throw new Error("Invalid connection.");

    await requireWorkspaceAccess(user.id, workspaceId, ["OWNER", "ADMIN"]);
    const admin = createSupabaseAdminClient();
    const { data: connection, error } = await admin
      .from("social_connections")
      .select("id, provider, composio_connected_account_id, metadata")
      .eq("id", connectionId)
      .eq("workspace_id", workspaceId)
      .maybeSingle();
    if (error || !connection) throw new Error("Connection not found.");

    const provider = providerMap[connection.provider];
    if (!provider) throw new Error("Unsupported connection provider.");
    if (connection.composio_connected_account_id) {
      if (connectionUsesZernio(connection.metadata)) {
        await deleteZernioAccount(
          connection.composio_connected_account_id,
        ).catch((disconnectError) => {
          console.warn("Zernio TikTok disconnect failed", {
            connectionId: connection.id,
            disconnectError:
              disconnectError instanceof Error
                ? disconnectError.message
                : String(disconnectError),
          });
        });
      } else {
        await disconnectComposioSocialAccount({
          provider,
          connectedAccountId: connection.composio_connected_account_id,
        });
      }
    }

    const { error: updateError } = await admin
      .from("social_connections")
      .update({
        status: "DISABLED",
        composio_connected_account_id: null,
        account_external_id: null,
        account_name: null,
        metadata: {},
        oauth_state_hash: randomBytes(32).toString("hex"),
        last_verified_at: new Date().toISOString(),
      })
      .eq("id", connection.id);
    if (updateError) throw updateError;

    return NextResponse.redirect(
      new URL(
        `/app/settings?disconnected=${connection.provider}`,
        publicOrigin,
      ),
      303,
    );
  } catch (error) {
    console.error("Social connection disconnect failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.redirect(
      new URL("/app/settings?disconnect=failed", publicOrigin),
      303,
    );
  }
}
