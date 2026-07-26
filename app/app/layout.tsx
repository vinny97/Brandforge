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
  const { count: confirmedBrandCount } = membership
    ? await createSupabaseAdminClient()
        .from("brands")
        .select("id", { count: "exact", head: true })
        .eq("workspace_id", membership.workspace_id)
        .eq("onboarding_status", "COMPLETE")
    : { count: 0 };
  const { count: activeInstagramCount } = membership
    ? await createSupabaseAdminClient()
        .from("social_connections")
        .select("id", { count: "exact", head: true })
        .eq("workspace_id", membership.workspace_id)
        .eq("provider", "INSTAGRAM")
        .eq("status", "ACTIVE")
    : { count: 0 };
  const hasCompletedSetup = Boolean(
    confirmedBrandCount && activeInstagramCount,
  );
  const creditBalance = membership
    ? await getWorkspaceCreditBalance(membership.workspace_id)
    : null;
  return (
    <AppShell
      workspaceName={workspace?.name}
      userEmail={user.email}
      hasConfirmedBrand={hasCompletedSetup}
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
