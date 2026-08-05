"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/require-user";
import { uploadBrandAssetForUser } from "@/lib/assets/upload-service";
import { isBrandAssetLibraryCategory } from "@/lib/assets/library-categories";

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

  revalidatePath("/app/onboarding");
  revalidatePath("/app/brand/assets");
  revalidatePath(`/app/brands/${brandId}`);

  const params = new URLSearchParams({
    brandId,
    step: nextStep || "preferences",
  });
  if (files.length) params.set("photos", "uploaded");
  if (returnTo) params.set("returnTo", returnTo);
  redirect(`/app/onboarding?${params.toString()}`);
}
