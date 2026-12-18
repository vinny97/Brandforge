import "server-only";

import { canConnectSocialAccount, type PlanKey } from "@/lib/billing/plans";
import { isInternalAdminEmail } from "@/lib/brandforge/page-context";
import { isInternalTestWorkspace } from "@/lib/internal-testing/billing";

export async function canWorkspaceConnectSocialAccount(input: {
  workspaceId: string;
  userEmail?: string | null;
  plan: PlanKey;
  activeCount: number;
}) {
  if (isInternalAdminEmail(input.userEmail)) return true;
  if (await isInternalTestWorkspace(input.workspaceId)) return true;
  return canConnectSocialAccount(input.plan, input.activeCount);
}
