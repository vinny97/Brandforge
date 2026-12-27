import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { requireUser } from "@/lib/auth/require-user";
import {
  getCurrentWorkspace,
  listWorkspaceMemberships,
} from "@/lib/auth/workspace-access";
import { AppShell } from "@/components/brandforge/app-shell";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isStripeBillingEnabled } from "@/lib/billing/config";
import { getWorkspaceBilling } from "@/lib/billing/stripe";
import {
  billingGateIsRequired,
  billingStatusAllowsAccess,
} from "@/lib/billing/policies";
import {
  ensureWorkspaceBilling,
  getWorkspaceCreditBalance,
} from "@/lib/billing/credits";
import {
  getInternalTestWorkspaceForWorkspace,
  isInternalTestAdmin,
} from "@/lib/internal-testing/access";
import { getSimulatedCreditBalance } from "@/lib/internal-testing/billing";
import {
  isQuickCreateInlineMediaEnabled,
  isQuickCreateFollowUpEnabled,
  isQuickCreateModalEnabled,
  isQuickCreateProposalEnabled,
  isQuickCreateResultsEnabled,
  isCreativeIntelligenceEnabled,
  isInboxEnabled,
} from "@/lib/config/features";
import { resolvePostAuthDestinationForUser } from "@/lib/onboarding/destination";
import { isBusinessIntelligenceAvailableForWorkspace } from "@/lib/opportunities/rollout";
import { isInternalAdminEmail } from "@/lib/brandforge/page-context";
import { SetupRouteRedirect } from "@/components/brandforge/setup-route-redirect";

export default async function AuthenticatedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUser();
  const isInternalAdmin = isInternalAdminEmail(user.email);
  const internalTestAdmin = await isInternalTestAdmin(user.id);
  const [membership, memberships] = await Promise.all([
    getCurrentWorkspace(user.id),
    internalTestAdmin ? listWorkspaceMemberships(user.id) : Promise.resolve([]),
  ]);
  const currentTestWorkspace = membership
    ? await getInternalTestWorkspaceForWorkspace(membership.workspace_id)
    : null;
  const requestHeaders = await headers();
  const requestPath =
    requestHeaders.get("x-brandforge-request-path") ?? "/app";
  const isRscRequest = requestHeaders.get("rsc") === "1";
  const isSetupRoute =
    requestPath.startsWith("/app/onboarding") ||
    requestPath.startsWith("/app/subscribe");
  const onboardingDestination = await resolvePostAuthDestinationForUser({
    userId: user.id,
    userEmail: user.email,
    requestedPath: requestPath,
    internalTestWorkspace: Boolean(currentTestWorkspace),
  });
  if (onboardingDestination !== requestPath) {
    if (isRscRequest) return <SetupRouteRedirect to={onboardingDestination} />;
    redirect(onboardingDestination);
  }
  const quickCreateInternalRollout = Boolean(
    currentTestWorkspace?.status === "ACTIVE" &&
    currentTestWorkspace.billing_mode === "INTERNAL_TEST" &&
    currentTestWorkspace.publishing_disabled,
  );
  if (membership && !currentTestWorkspace)
    await ensureWorkspaceBilling(membership.workspace_id);
  // Billing gate: normal customers need trialing/active subscription for product routes.
  // Bypass for internal admins (INTERNAL_ADMIN_EMAILS) and explicit internal test workspaces.
  if (
    membership &&
    !isInternalAdmin &&
    !currentTestWorkspace &&
    !isSetupRoute &&
    billingGateIsRequired(isStripeBillingEnabled())
  ) {
    const billing = await getWorkspaceBilling(membership.workspace_id);
    if (!billingStatusAllowsAccess(billing?.status)) {
      const subscribeUrl = `/app/subscribe?returnTo=${encodeURIComponent(requestPath)}`;
      if (isRscRequest) return <SetupRouteRedirect to={subscribeUrl} />;
      redirect(subscribeUrl);
    }
  }
  const admin = createSupabaseAdminClient();
  const intelligenceEnabled = membership
    ? await isBusinessIntelligenceAvailableForWorkspace(
        admin,
        membership.workspace_id,
      )
    : false;
  const testWorkspaceIds = memberships.map((item) => item.workspace_id);
  const { data: internalTestWorkspaces } =
    internalTestAdmin && testWorkspaceIds.length
      ? await admin
          .from("internal_test_workspaces")
          .select("id,workspace_id,status")
          .in("workspace_id", testWorkspaceIds)
      : { data: [] };
  const internalTestByWorkspace = new Map(
    (internalTestWorkspaces ?? []).map((item) => [
      item.workspace_id,
      { id: item.id, status: item.status },
    ]),
  );
  const [brandResult, profileResult, notificationsResult, creditBalance] =
    membership
      ? await Promise.all([
          admin
            .from("brands")
            .select("id", { count: "exact", head: true })
            .eq("workspace_id", membership.workspace_id)
            .in("onboarding_status", ["REVIEW_REQUIRED", "COMPLETE"]),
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
          currentTestWorkspace
            ? getSimulatedCreditBalance(currentTestWorkspace.id)
            : getWorkspaceCreditBalance(membership.workspace_id),
        ])
      : [{ count: 0 }, { data: null }, { data: [] }, null];
  const displayName =
    profileResult.data?.display_name ||
    (typeof user.user_metadata?.display_name === "string"
      ? user.user_metadata.display_name
      : undefined);
  return (
    <AppShell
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
        typeof creditBalance === "number"
          ? creditBalance
          : creditBalance
            ? creditBalance.monthly_credits_remaining +
              creditBalance.purchased_credits_remaining
            : undefined
      }
      isInternalTestAdmin={internalTestAdmin}
      isAdmin={isInternalAdmin || internalTestAdmin}
      intelligenceEnabled={intelligenceEnabled}
      creativeIntelligenceEnabled={isCreativeIntelligenceEnabled()}
      inboxEnabled={isInboxEnabled()}
      currentWorkspaceId={membership?.workspace_id}
      workspaceOptions={memberships
        .filter((item) => {
          const testWorkspace = internalTestByWorkspace.get(item.workspace_id);
          return (
            !testWorkspace ||
            testWorkspace.status === "ACTIVE" ||
            item.workspace_id === membership?.workspace_id
          );
        })
        .map((item) => {
          const workspace = Array.isArray(item.workspaces)
            ? item.workspaces[0]
            : item.workspaces;
          return {
            id: item.workspace_id,
            name: workspace?.name ?? "Workspace",
            isInternalTest: internalTestByWorkspace.has(item.workspace_id),
          };
        })}
      isCurrentWorkspaceInternalTest={Boolean(currentTestWorkspace)}
      canManageWorkspace={Boolean(
        membership && ["OWNER", "ADMIN"].includes(membership.role),
      )}
      quickCreateEnabled={
        quickCreateInternalRollout || isQuickCreateModalEnabled()
      }
      quickCreateInlineMediaEnabled={
        quickCreateInternalRollout || isQuickCreateInlineMediaEnabled()
      }
      quickCreateProposalEnabled={
        quickCreateInternalRollout || isQuickCreateProposalEnabled()
      }
      quickCreateResultsEnabled={
        quickCreateInternalRollout || isQuickCreateResultsEnabled()
      }
      quickCreateFollowUpEnabled={
        quickCreateInternalRollout || isQuickCreateFollowUpEnabled()
      }
    >
      {children}
    </AppShell>
  );
}
