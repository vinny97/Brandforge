import "server-only";

import { getCurrentWorkspace } from "@/lib/auth/workspace-access";
import { isPostRegistrationOnboardingEnabled } from "@/lib/config/features";
import { billingStatusAllowsAccess } from "@/lib/billing/policies";
import { getWorkspaceBilling } from "@/lib/billing/stripe";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  getWorkspaceOnboarding,
  resolvePostAuthDestination,
  safeOnboardingReturnPath,
} from "./state";

/**
 * The sole server-side destination policy for login, authenticated routes,
 * workspace switching, and future invite acceptance.
 */
export async function resolvePostAuthDestinationForUser(input: {
  userId: string;
  requestedPath?: string;
  internalTestWorkspace?: boolean;
}) {
  const requestedPath = safeOnboardingReturnPath(input.requestedPath);
  if (!isPostRegistrationOnboardingEnabled() || input.internalTestWorkspace)
    return requestedPath;

  const membership = await getCurrentWorkspace(input.userId);
  if (!membership)
    return requestedPath.startsWith("/app/onboarding")
      ? requestedPath
      : `/app/onboarding${requestedPath === "/app" ? "" : `?returnTo=${encodeURIComponent(requestedPath)}`}`;

  let hasActiveSubscription = false;
  try {
    const billing = await getWorkspaceBilling(membership.workspace_id);
    hasActiveSubscription = billingStatusAllowsAccess(billing?.status);
  } catch {
    hasActiveSubscription = false;
  }

  return resolvePostAuthDestination({
    featureEnabled: true,
    membershipRole: membership.role,
    userId: input.userId,
    onboarding: await getWorkspaceOnboarding(
      createSupabaseAdminClient(),
      membership.workspace_id,
    ),
    requestedPath,
    hasActiveSubscription,
  });
}
