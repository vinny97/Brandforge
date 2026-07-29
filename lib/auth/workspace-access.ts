import "server-only";

import { cookies } from "next/headers";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { WorkspaceAccessError } from "@/lib/domain/errors";
import type { WorkspaceMembership, WorkspaceRole } from "@/lib/domain/types";
import { roleIsAllowed } from "@/lib/domain/policies";

export const ACTIVE_WORKSPACE_COOKIE = "brandforge_active_workspace";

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
    .eq("status", "ACTIVE")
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
  const selectedWorkspaceId = (await cookies()).get(
    ACTIVE_WORKSPACE_COOKIE,
  )?.value;
  let request = admin
    .from("workspace_members")
    .select("workspace_id, role, status, workspaces(id, name, slug)")
    .eq("user_id", userId)
    .eq("status", "ACTIVE");
  if (selectedWorkspaceId)
    request = request.eq("workspace_id", selectedWorkspaceId);
  const selected = await request
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (selected.error) throw selected.error;
  if (selected.data) return selected.data;

  const { data, error } = await admin
    .from("workspace_members")
    .select("workspace_id, role, status, workspaces(id, name, slug)")
    .eq("user_id", userId)
    .eq("status", "ACTIVE")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function listWorkspaceMemberships(userId: string) {
  const { data, error } = await createSupabaseAdminClient()
    .from("workspace_members")
    .select("workspace_id, role, status, workspaces(id, name, slug)")
    .eq("user_id", userId)
    .eq("status", "ACTIVE")
    .order("created_at", { ascending: true });
  if (error) throw error;
  return data ?? [];
}

export async function setCurrentWorkspace(workspaceId: string) {
  (await cookies()).set(ACTIVE_WORKSPACE_COOKIE, workspaceId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
}
