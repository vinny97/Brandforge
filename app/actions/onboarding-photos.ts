"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/require-user";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { uploadBrandAssetForUser } from "@/lib/assets/upload-service";
import { isBrandAssetLibraryCategory } from "@/lib/assets/library-categories";
import { OnboardingPreviewService } from "@/lib/onboarding/preview-service";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

function safeReturnTo(value: string | null) {
  if (!value || !value.startsWith("/")) return undefined;
  return value;
}

/**
 * Multi-photo upload during onboarding, then continue to the next wizard step.
 * Empty upload still advances so photos stay optional.
 */
export async function uploadOnboardingPhotos(formData: FormData) {
  const user = await requireUser();
  const brandId = String(formData.get("brandId") ?? "");
  if (!brandId) throw new Error("Missing brand.");
  const nextStep = String(formData.get("nextStep") ?? "preferences").trim();
  const runId = String(formData.get("runId") ?? "")
    .trim()
    .slice(0, 80);
  const returnTo = safeReturnTo(String(formData.get("returnTo") ?? ""));
  const rawCategory = String(formData.get("category") ?? "LIFESTYLE");
  const category = isBrandAssetLibraryCategory(rawCategory)
    ? rawCategory
    : "LIFESTYLE";

  const files = formData
    .getAll("files")
    .filter((file): file is File => file instanceof File && file.size > 0)
    .slice(0, 8);

  for (const file of files) {
    await uploadBrandAssetForUser({
      userId: user.id,
      brandId,
      file,
      category,
    });
  }

  // Start the two preview renders only after the optional photo decision. This
  // lets the resolver see newly uploaded real assets, while all subsequent
  // one-question screens remain available during Trigger.dev generation.
  try {
    const admin = createSupabaseAdminClient();
    const { data: brand, error } = await admin
      .from("brands")
      .select("workspace_id")
      .eq("id", brandId)
      .single();
    if (error || !brand) throw error ?? new Error("Brand not found.");
    await requireWorkspaceAccess(user.id, brand.workspace_id, [
      "OWNER",
      "ADMIN",
      "EDITOR",
    ]);
    await new OnboardingPreviewService(admin).prepare({
      runId: runId || brandId,
      workspaceId: brand.workspace_id,
      brandId,
    });
  } catch (error) {
    // Preferences and the finishing status poll both retry this idempotently.
    console.warn("Preview prepare after onboarding photos failed", {
      brandId,
      reason: error instanceof Error ? error.message : "UNKNOWN",
    });
  }

  revalidatePath("/app/onboarding");
  revalidatePath("/app/brand/assets");
  revalidatePath(`/app/brands/${brandId}`);

  const params = new URLSearchParams({
    brandId,
    step: nextStep || "preferences",
  });
  if (files.length) params.set("photos", "uploaded");
  if (runId) params.set("runId", runId);
  if (returnTo) params.set("returnTo", returnTo);
  redirect(`/app/onboarding?${params.toString()}`);
}
