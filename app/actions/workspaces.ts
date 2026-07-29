"use server";

import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/require-user";
import {
  requireWorkspaceAccess,
  setCurrentWorkspace,
} from "@/lib/auth/workspace-access";
import {
  getInternalTestWorkspaceForWorkspace,
  requireInternalTestWorkspaceAccess,
} from "@/lib/internal-testing/access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function switchWorkspace(formData: FormData) {
  const user = await requireUser();
  const workspaceId = String(formData.get("workspaceId") ?? "");
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      workspaceId,
    )
  )
    throw new Error("WORKSPACE_ACCESS_DENIED");

  await requireWorkspaceAccess(user.id, workspaceId);
  const testWorkspace = await getInternalTestWorkspaceForWorkspace(workspaceId);
  if (testWorkspace) {
    await requireInternalTestWorkspaceAccess(user.id, testWorkspace.id);
    if (testWorkspace.status !== "ACTIVE")
      throw new Error("INTERNAL_TEST_WORKSPACE_ARCHIVED");
  }

  await setCurrentWorkspace(workspaceId);
  const { data: brand, error } = await createSupabaseAdminClient()
    .from("brands")
    .select("id,onboarding_status")
    .eq("workspace_id", workspaceId)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (brand && brand.onboarding_status !== "COMPLETE")
    redirect(
      `/app/onboarding?brandId=${brand.id}&step=${
        brand.onboarding_status === "DRAFT" ? "analyse" : "review"
      }`,
    );
  redirect("/app");
}
