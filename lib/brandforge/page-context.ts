import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/require-user";
import { getCurrentWorkspace } from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function getBrandForgePageContext(options?: {
  allowNoBrand?: boolean;
}) {
  const user = await requireUser();
  const membership = await getCurrentWorkspace(user.id);
  if (!membership) redirect("/app/onboarding");
  const database = createSupabaseAdminClient();
  const { data: brand, error } = await database
    .from("brands")
    .select("*")
    .eq("workspace_id", membership.workspace_id)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (!brand && !options?.allowNoBrand) redirect("/app/onboarding");
  return {
    user,
    database,
    workspaceId: membership.workspace_id,
    role: membership.role,
    brand,
  };
}

export function isInternalAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  const allowList = new Set(
    (process.env.INTERNAL_ADMIN_EMAILS ?? "")
      .split(",")
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean),
  );
  return allowList.has(email.trim().toLowerCase());
}

export async function requireInternalAdmin() {
  const user = await requireUser();
  if (!isInternalAdminEmail(user.email)) redirect("/app");
  return { user, database: createSupabaseAdminClient() };
}
