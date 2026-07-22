import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { WorkspaceAccessError } from "@/lib/domain/errors";
import type { WorkspaceMembership, WorkspaceRole } from "@/lib/domain/types";
import { roleIsAllowed } from "@/lib/domain/policies";

export async function requireWorkspaceAccess(
  userId: string,
  workspaceId: string,
  allowedRoles?: WorkspaceRole[],
): Promise<WorkspaceMembership> {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("workspace_members")
    .select("id, workspace_id, user_id, role")
    .eq("workspace_id", workspaceId)
    .eq("user_id", userId)
    .maybeSingle();

  if (
    error ||
    !data ||
    !roleIsAllowed(data.role as WorkspaceRole, allowedRoles)
  ) {
    throw new WorkspaceAccessError();
  }
  return data as WorkspaceMembership;
}

export async function getCurrentWorkspace(userId: string) {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("workspace_members")
    .select("workspace_id, role, workspaces(id, name, slug)")
    .eq("user_id", userId)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data;
}
