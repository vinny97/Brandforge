"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/require-user";
import { uploadBrandAssetForUser } from "@/lib/assets/upload-service";
import { isBrandAssetLibraryCategory } from "@/lib/assets/library-categories";
import {
  prePaymentOnboardingSteps,
  safeOnboardingReturnPath,
} from "@/lib/onboarding/state";

/**
 * Multi-photo upload during onboarding, then continue to the next wizard step.
 * Empty upload still advances so photos stay optional.
 */
export async function uploadOnboardingPhotos(formData: FormData) {
  const user = await requireUser();
  const brandId = String(formData.get("brandId") ?? "");
  if (!brandId) throw new Error("Missing brand.");
  const requestedStep = String(formData.get("nextStep") ?? "preferences").trim();
  const nextStep = prePaymentOnboardingSteps.has(requestedStep)
    ? requestedStep
    : "preferences";
  const runId = String(formData.get("runId") ?? "")
    .trim()
    .slice(0, 80);
  const rawReturnTo = String(formData.get("returnTo") ?? "").trim();
  const returnTo = rawReturnTo ? safeOnboardingReturnPath(rawReturnTo) : undefined;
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

  // Preview generation begins after the customer has supplied the commercial
  // brief (goal, priority offer and audience). Starting here would queue
  // generic concepts before those answers can influence the first two posts.

  revalidatePath("/app/onboarding");
  revalidatePath("/app/brand/assets");
  revalidatePath(`/app/brands/${brandId}`);

  const params = new URLSearchParams({
    brandId,
    step: nextStep,
  });
  if (files.length) params.set("photos", "uploaded");
  if (runId) params.set("runId", runId);
  if (returnTo && returnTo !== "/app") params.set("returnTo", returnTo);
  redirect(`/app/onboarding?${params.toString()}`);
}
