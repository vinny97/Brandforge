"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireUser } from "@/lib/auth/require-user";
import { requireInternalTestWorkspaceAccess } from "@/lib/internal-testing/access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const preferenceSchema = z.enum([
  "workspace_default",
  "real_assets",
  "balanced",
  "general_images",
]);

export async function updateSlideshowTestControls(
  internalTestWorkspaceId: string,
  formData: FormData,
) {
  const user = await requireUser();
  const testWorkspace = await requireInternalTestWorkspaceAccess(
    user.id,
    internalTestWorkspaceId,
    { write: true },
  );
  const controls = {
    forcedPreference: preferenceSchema.parse(
      formData.get("forcedPreference") ?? "workspace_default",
    ),
    disableStock: formData.get("disableStock") === "on",
    disableAi: formData.get("disableAi") === "on",
    simulateNoRealAssets: formData.get("simulateNoRealAssets") === "on",
    simulateNoStockResults: formData.get("simulateNoStockResults") === "on",
    simulateEvidenceRequired: formData.get("simulateEvidenceRequired") === "on",
    simulateDiscoveredAsset: formData.get("simulateDiscoveredAsset") === "on",
    simulateUnapprovedAsset: formData.get("simulateUnapprovedAsset") === "on",
  };
  const { error } = await createSupabaseAdminClient()
    .from("workspace_settings")
    .update({ slideshow_test_controls: controls })
    .eq("workspace_id", testWorkspace.workspace_id);
  if (error) throw error;
  revalidatePath(`/app/testing/${internalTestWorkspaceId}`);
}
