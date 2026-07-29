import "server-only";

import { getInternalTestWorkspaceForWorkspace } from "@/lib/internal-testing/access";

export async function isQuickCreateInternalRolloutWorkspace(
  workspaceId: string,
) {
  const workspace = await getInternalTestWorkspaceForWorkspace(workspaceId);
  return Boolean(
    workspace &&
    workspace.status === "ACTIVE" &&
    workspace.billing_mode === "INTERNAL_TEST" &&
    workspace.publishing_disabled,
  );
}

export async function isQuickCreateCapabilityAvailable(
  workspaceId: string,
  globallyEnabled: boolean,
) {
  return (
    globallyEnabled ||
    (await isQuickCreateInternalRolloutWorkspace(workspaceId))
  );
}
