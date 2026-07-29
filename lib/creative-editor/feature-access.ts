import "server-only";

import {
  isCreativeEditorEnabled,
  isCreativeEditorInternalTestingEnabled,
} from "@/lib/config/features";
import { getInternalTestWorkspaceForWorkspace } from "@/lib/internal-testing/access";

export async function isCreativeEditorRouteAvailable(workspaceId: string) {
  if (!isCreativeEditorEnabled()) return false;
  if (!isCreativeEditorInternalTestingEnabled()) return true;
  const internalWorkspace =
    await getInternalTestWorkspaceForWorkspace(workspaceId);
  return Boolean(
    internalWorkspace?.status === "ACTIVE" &&
    internalWorkspace.billing_mode === "INTERNAL_TEST" &&
    internalWorkspace.publishing_disabled,
  );
}
