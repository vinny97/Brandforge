import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/require-user";
import { getCurrentWorkspace } from "@/lib/auth/workspace-access";
import { AppShell } from "@/components/brandforge/app-shell";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isStripeBillingEnabled } from "@/lib/billing/config";
import { getWorkspaceBilling } from "@/lib/billing/stripe";
import { billingStatusAllowsAccess } from "@/lib/billing/policies";
import {
  ensureWorkspaceBilling,
  getWorkspaceCreditBalance,
} from "@/lib/billing/credits";
import {
  isBrandKnowledgeV2Enabled,
  isWebsiteIntelligenceV1Enabled,
} from "@/lib/config/features";

export default async function AuthenticatedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUser();
  const membership = await getCurrentWorkspace(user.id);
  if (membership) await ensureWorkspaceBilling(membership.workspace_id);
  if (membership && isStripeBillingEnabled()) {
    const billing = await getWorkspaceBilling(membership.workspace_id);
    if (!billingStatusAllowsAccess(billing?.status)) {
      redirect(
        `/billing/start?workspaceId=${membership.workspace_id}&returnTo=%2Fapp`,
      );
    }
  }
  const workspace = membership?.workspaces as unknown as {
    name?: string;
  } | null;
  const admin = createSupabaseAdminClient();
  const [brandResult, profileResult, notificationsResult, creditBalance] =
    membership
      ? await Promise.all([
          admin
            .from("brands")
            .select("id", { count: "exact", head: true })
            .eq("workspace_id", membership.workspace_id)
            .eq("onboarding_status", "COMPLETE"),
          admin
            .from("profiles")
            .select("display_name")
            .eq("id", user.id)
            .maybeSingle(),
          admin
            .from("notifications")
            .select("id,title,message,action_url,read_at,created_at")
            .eq("workspace_id", membership.workspace_id)
            .or(`user_id.is.null,user_id.eq.${user.id}`)
            .order("created_at", { ascending: false })
            .limit(8),
          getWorkspaceCreditBalance(membership.workspace_id),
        ])
      : [{ count: 0 }, { data: null }, { data: [] }, null];
  const displayName =
    profileResult.data?.display_name ||
    (typeof user.user_metadata?.display_name === "string"
      ? user.user_metadata.display_name
      : undefined);
  return (
    <AppShell
      workspaceName={workspace?.name}
      userEmail={user.email}
      displayName={displayName}
      hasConfirmedBrand={Boolean(brandResult.count)}
      notifications={(notificationsResult.data ?? []).map((notification) => ({
        id: notification.id,
        title: notification.title,
        message: notification.message,
        actionUrl: notification.action_url,
        readAt: notification.read_at,
        createdAt: notification.created_at,
      }))}
      credits={
        creditBalance
          ? creditBalance.monthly_credits_remaining +
            creditBalance.purchased_credits_remaining
          : undefined
      }
      brandKnowledgeV2={isBrandKnowledgeV2Enabled()}
      websiteIntelligenceV1={isWebsiteIntelligenceV1Enabled()}
    >
      {children}
    </AppShell>
  );
}
