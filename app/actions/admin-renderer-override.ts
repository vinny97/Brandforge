"use server";

import { revalidatePath } from "next/cache";

import { requireUser } from "@/lib/auth/require-user";
import { requireInternalTestWorkspaceAccess } from "@/lib/internal-testing/access";
import { creativeRendererOverrideSchema } from "@/lib/internal-testing/renderer-override";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

function optionalFormString(value: FormDataEntryValue | null): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export async function updateAdminRendererOverride(
  internalTestWorkspaceId: string,
  formData: FormData,
) {
  const user = await requireUser();
  const testWorkspace = await requireInternalTestWorkspaceAccess(
    user.id,
    internalTestWorkspaceId,
    { write: true },
  );

  const override = creativeRendererOverrideSchema.parse({
    mode: formData.get("mode") ?? "auto",
    storedTemplateKey: optionalFormString(formData.get("storedTemplateKey")),
    imejisDesignId: optionalFormString(formData.get("imejisDesignId")),
  });

  const database = createSupabaseAdminClient();
  const { data: existingSettings, error: readError } = await database
    .from("workspace_settings")
    .select("slideshow_test_controls")
    .eq("workspace_id", testWorkspace.workspace_id)
    .maybeSingle();
  if (readError) throw readError;

  const existingControls =
    existingSettings?.slideshow_test_controls &&
    typeof existingSettings.slideshow_test_controls === "object"
      ? (existingSettings.slideshow_test_controls as Record<string, unknown>)
      : {};

  const { error: updateError } = await database
    .from("workspace_settings")
    .update({
      slideshow_test_controls: {
        ...existingControls,
        creativeRendererOverride: override,
      },
    })
    .eq("workspace_id", testWorkspace.workspace_id);
  if (updateError) throw updateError;

  revalidatePath(`/app/testing/${internalTestWorkspaceId}`);
  revalidatePath(`/admin/testing/${internalTestWorkspaceId}`);
}
