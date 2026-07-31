import { NextResponse, type NextRequest } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { assertSameOrigin } from "@/lib/billing/request-security";
import { getPublicOrigin } from "@/lib/http/public-origin";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { ComposioSocialConnectionService } from "@/lib/social/composio";

const refreshableProviders = new Set(["INSTAGRAM", "TIKTOK"]);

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
      .select(
        "id,provider,composio_connected_account_id,account_external_id,account_name,metadata",
      )
      .eq("id", connectionId)
      .eq("workspace_id", workspaceId)
      .eq("status", "ACTIVE")
      .maybeSingle();
    if (error || !connection || !connection.composio_connected_account_id)
      throw new Error("Connection not found.");
    if (!refreshableProviders.has(connection.provider))
      throw new Error("That connection cannot refresh its profile yet.");

    const service = new ComposioSocialConnectionService();
    const verified =
      connection.provider === "INSTAGRAM"
        ? await service.verifyInstagramConnection({
            workspaceId,
            connectedAccountId: connection.composio_connected_account_id,
          })
        : await service.verifyTikTokConnection({
            workspaceId,
            connectedAccountId: connection.composio_connected_account_id,
          });
    if (verified.status !== "ACTIVE")
      throw new Error("Connection is inactive.");

    const { error: updateError } = await admin
      .from("social_connections")
      .update({
        account_external_id:
          verified.accountExternalId ?? connection.account_external_id,
        account_name: verified.accountName ?? connection.account_name,
        metadata: {
          ...(connection.metadata && typeof connection.metadata === "object"
            ? connection.metadata
            : {}),
          ...(verified.metadata ?? {}),
        },
        last_verified_at: new Date().toISOString(),
      })
      .eq("id", connection.id);
    if (updateError) throw updateError;

    return NextResponse.redirect(
      new URL("/app/settings?profile=updated", publicOrigin),
      303,
    );
  } catch (error) {
    console.error("Social connection profile refresh failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.redirect(
      new URL("/app/settings?profile=failed", publicOrigin),
      303,
    );
  }
}
