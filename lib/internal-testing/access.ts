import "server-only";

import { DomainError } from "@/lib/domain/errors";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export class InternalTestAccessError extends DomainError {
  constructor(
    code:
      | "ADMIN_REQUIRED"
      | "INTERNAL_TEST_WORKSPACE_REQUIRED"
      | "INTERNAL_TEST_ACCESS_DENIED"
      | "INTERNAL_TEST_RECORD_NOT_FOUND",
  ) {
    super(code, "You are not allowed to access this internal testing record.", 403);
  }
}

export async function requireInternalTestAdmin(userId: string) {
  if (!(await isInternalTestAdmin(userId)))
    throw new InternalTestAccessError("ADMIN_REQUIRED");
  return { user_id: userId };
}

export async function isInternalTestAdmin(userId: string) {
  const { data, error } = await createSupabaseAdminClient()
    .from("internal_test_admins")
    .select("user_id")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

export async function requireInternalTestWorkspaceAccess(
  userId: string,
  internalTestWorkspaceId: string,
  options: { write?: boolean } = {},
) {
  await requireInternalTestAdmin(userId);
  const database = createSupabaseAdminClient();
  const { data: testWorkspace, error } = await database
    .from("internal_test_workspaces")
    .select("id,workspace_id,brand_id,status,billing_mode,publishing_disabled")
    .eq("id", internalTestWorkspaceId)
    .maybeSingle();
  if (error) throw error;
  if (!testWorkspace)
    throw new InternalTestAccessError("INTERNAL_TEST_RECORD_NOT_FOUND");
  if (!testWorkspace.publishing_disabled || testWorkspace.billing_mode !== "INTERNAL_TEST")
    throw new InternalTestAccessError("INTERNAL_TEST_WORKSPACE_REQUIRED");
  const { data: membership, error: membershipError } = await database
    .from("internal_test_workspace_members")
    .select("role")
    .eq("internal_test_workspace_id", internalTestWorkspaceId)
    .eq("user_id", userId)
    .maybeSingle();
  if (membershipError || !membership || (options.write && membership.role !== "MANAGER"))
    throw new InternalTestAccessError("INTERNAL_TEST_ACCESS_DENIED");
  return testWorkspace;
}

export async function getInternalTestWorkspaceForWorkspace(workspaceId: string) {
  const { data, error } = await createSupabaseAdminClient()
    .from("internal_test_workspaces")
    .select("id,workspace_id,status,billing_mode,publishing_disabled")
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function assertInternalTestPublishingDisabled(workspaceId: string) {
  const testWorkspace = await getInternalTestWorkspaceForWorkspace(workspaceId);
  if (testWorkspace?.publishing_disabled) {
    throw new DomainError(
      "INTERNAL_TEST_PUBLISHING_DISABLED",
      "Publishing is disabled for internal test workspaces.",
      403,
    );
  }
}
