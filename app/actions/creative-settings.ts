"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/require-user";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { creativeVisualSettingsSchema } from "@/lib/creatives/settings";
import { isSlideshowVisualPreferencesEnabled } from "@/lib/config/features";

export async function saveSlideshowVisualSettings(formData: FormData) {
  if (!isSlideshowVisualPreferencesEnabled())
    throw new Error("Slideshow visual preferences are not enabled yet.");
  const user = await requireUser();
  const workspaceId = String(formData.get("workspaceId") ?? "");
  await requireWorkspaceAccess(user.id, workspaceId, ["OWNER", "ADMIN"]);
  const settings = creativeVisualSettingsSchema.parse({
    slideshowVisualPreference: formData.get("slideshowVisualPreference"),
    allowStockSupportingImages:
      formData.get("allowStockSupportingImages") === "true",
    allowAiSupportingImages: formData.get("allowAiSupportingImages") === "true",
  });
  const admin = createSupabaseAdminClient();
  const { data: previous, error: previousError } = await admin
    .from("workspace_settings")
    .select(
      "slideshow_visual_preference,allow_stock_supporting_images,allow_ai_supporting_images",
    )
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  if (previousError) throw previousError;
  const { error } = await admin.from("workspace_settings").upsert({
    workspace_id: workspaceId,
    slideshow_visual_preference: settings.slideshowVisualPreference,
    allow_stock_supporting_images: settings.allowStockSupportingImages,
    allow_ai_supporting_images: settings.allowAiSupportingImages,
  });
  if (error) throw error;
  const { error: auditError } = await admin.from("usage_events").insert({
    workspace_id: workspaceId,
    user_id: user.id,
    event_type: "slideshow.visual_preference_saved",
    quantity: 1,
    metadata: {
      previous: previous ?? null,
      next: settings,
      existingPostsRegenerated: false,
    },
  });
  if (auditError) throw auditError;
  revalidatePath("/app/settings");
  redirect("/app/settings?creative=updated");
}
