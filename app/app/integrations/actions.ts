"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/require-user";
import {
  getCurrentWorkspace,
  requireWorkspaceAccess,
} from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  startShopify,
  verifyShopify,
  shopifyClient,
} from "@/lib/integrations/shopify";

async function workspace() {
  const user = await requireUser();
  const membership = await getCurrentWorkspace(user.id);
  if (!membership) throw new Error("Workspace unavailable");
  await requireWorkspaceAccess(user.id, membership.workspace_id, [
    "OWNER",
    "ADMIN",
  ]);
  return membership.workspace_id;
}
export async function connectShopify(form: FormData) {
  const workspaceId = await workspace();
  const brandId = z.string().uuid().parse(form.get("brandId"));
  const db = createSupabaseAdminClient();
  const { data: brand, error } = await db
    .from("brands")
    .select("id")
    .eq("workspace_id", workspaceId)
    .eq("id", brandId)
    .maybeSingle();
  if (error || !brand) throw new Error("Brand unavailable");
  const { data: existing, error: lookupError } = await db
    .from("shopify_connections")
    .select("status")
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  if (lookupError) throw lookupError;
  if (existing)
    throw new Error("Disconnect the existing store before connecting another.");
  const appUrl = process.env.APP_URL;
  if (!appUrl) throw new Error("APP_URL is required");
  const request = await startShopify(
    workspaceId,
    new URL("/app/integrations", appUrl).toString(),
  );
  const { error: saveError } = await db
    .from("shopify_connections")
    .insert({
      workspace_id: workspaceId,
      brand_id: brandId,
      composio_account_id: request.id,
      status: "PENDING",
    });
  if (saveError) {
    try {
      await shopifyClient().client.connectedAccounts.delete(request.id);
    } catch {}
    throw saveError;
  }
  redirect(request.redirectUrl!);
}
export async function confirmShopify() {
  const workspaceId = await workspace();
  const db = createSupabaseAdminClient();
  const { data, error } = await db
    .from("shopify_connections")
    .select("composio_account_id")
    .eq("workspace_id", workspaceId)
    .single();
  if (error || !data) throw new Error("Connection unavailable");
  await verifyShopify(workspaceId, data.composio_account_id);
  const result = await db
    .from("shopify_connections")
    .update({ status: "ACTIVE", updated_at: new Date().toISOString() })
    .eq("workspace_id", workspaceId)
    .eq("composio_account_id", data.composio_account_id);
  if (result.error) throw result.error;
  revalidatePath("/app/integrations");
}
export async function disconnectShopify() {
  const workspaceId = await workspace();
  const db = createSupabaseAdminClient();
  const { data, error } = await db
    .from("shopify_connections")
    .select("composio_account_id")
    .eq("workspace_id", workspaceId)
    .single();
  if (error || !data) throw new Error("Connection unavailable");
  await shopifyClient().client.connectedAccounts.delete(
    data.composio_account_id,
  );
  const result = await db
    .from("shopify_connections")
    .delete()
    .eq("workspace_id", workspaceId)
    .eq("composio_account_id", data.composio_account_id);
  if (result.error) throw result.error;
  revalidatePath("/app/integrations");
}
