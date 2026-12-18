import "server-only";

import { getCurrentWorkspace } from "@/lib/auth/workspace-access";
import { isPostRegistrationOnboardingEnabled } from "@/lib/config/features";
import { billingStatusAllowsAccess } from "@/lib/billing/policies";
import { getWorkspaceBilling } from "@/lib/billing/stripe";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isInternalAdminEmail } from "@/lib/brandforge/page-context";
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
  userEmail?: string | null;
  requestedPath?: string;
  internalTestWorkspace?: boolean;
}) {
  const requestedPath = safeOnboardingReturnPath(input.requestedPath);
  if (!isPostRegistrationOnboardingEnabled() || input.internalTestWorkspace)
    return requestedPath;

  // Internal admins (INTERNAL_ADMIN_EMAILS) bypass customer onboarding only.
  if (process.env.INTERNAL_ADMIN_EMAILS?.trim()) {
    let email = input.userEmail ?? null;
    if (!email) {
      try {
        const { data } =
          await createSupabaseAdminClient().auth.admin.getUserById(
            input.userId,
          );
        email = data.user?.email ?? null;
      } catch {
        email = null;
      }
    }
    if (isInternalAdminEmail(email)) return requestedPath;
  }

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
