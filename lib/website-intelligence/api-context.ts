import "server-only";

import { requireUser } from "@/lib/auth/require-user";
import {
  getCurrentWorkspace,
  requireWorkspaceAccess,
} from "@/lib/auth/workspace-access";
import type { WorkspaceRole } from "@/lib/domain/types";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isBusinessIntelligenceAvailableForWorkspace } from "@/lib/opportunities/rollout";

export async function requireWebsiteIntelligenceContext(
  allowedRoles: WorkspaceRole[],
) {
  const user = await requireUser();
  const membership = await getCurrentWorkspace(user.id);
  if (!membership) return null;
  await requireWorkspaceAccess(user.id, membership.workspace_id, allowedRoles);
  const database = createSupabaseAdminClient();
  if (
    !(await isBusinessIntelligenceAvailableForWorkspace(
      database,
      membership.workspace_id,
    ))
  )
    return null;
  const { data: brand, error } = await database
    .from("brands")
    .select("*")
    .eq("workspace_id", membership.workspace_id)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (!brand) return null;
  return {
    user,
    membership,
    database,
    brand,
    workspaceId: membership.workspace_id,
  };
}
