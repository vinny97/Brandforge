import "server-only";

import { requireUser } from "@/lib/auth/require-user";
import {
  getCurrentWorkspace,
  requireWorkspaceAccess,
} from "@/lib/auth/workspace-access";
import type { WorkspaceRole } from "@/lib/domain/types";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function requireOpportunityContext(
  requestedBrandId?: string | null,
  roles?: WorkspaceRole[],
) {
  const user = await requireUser();
  const membership = await getCurrentWorkspace(user.id);
  if (!membership) return null;
  if (roles)
    await requireWorkspaceAccess(user.id, membership.workspace_id, roles);
  const database = createSupabaseAdminClient();
  let query = database
    .from("brands")
    .select("id,name,workspace_id")
    .eq("workspace_id", membership.workspace_id);
  if (requestedBrandId) query = query.eq("id", requestedBrandId);
  const { data: brand, error } = await query
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (!brand) return null;
  return {
    user,
    workspaceId: membership.workspace_id,
    database,
    brand,
  };
}
