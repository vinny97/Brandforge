import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Persist finished creative generation onto the linked free-preview item.
 * Plan seeds are only placeholders; the creative brief/version is the truth.
 */
export type PreviewWriteBackInput = {
  projectId: string;
  versionId?: string | null;
  finalAssetId?: string | null;
  headline?: string | null;
  caption?: string | null;
  cta?: string | null;
  generationStatus: "MEDIA_READY" | "FAILED";
};

export type PreviewWriteBackResult = {
  updated: boolean;
  previewItemId?: string;
};

/**
 * A free onboarding render is only complete once its final asset and copy are
 * visible through the linked preview item. Treat a missing write-back as a
 * terminal generation failure instead of reporting a misleading success.
 */
export class OnboardingPreviewWriteBackError extends Error {
  override name = "ONBOARDING_PREVIEW_WRITEBACK_FAILED";
}

export function requireOnboardingPreviewWriteBack(
  result: PreviewWriteBackResult,
  projectId: string,
) {
  if (!result.updated) {
    throw new OnboardingPreviewWriteBackError(
      `The finished onboarding preview for project ${projectId} could not be saved.`,
    );
  }
  return result;
}

/**
 * Pure payload builder for tests and callers that already have final creative data.
 */
export function buildPreviewWriteBackPatch(input: PreviewWriteBackInput) {
  if (input.generationStatus === "FAILED") {
    return {
      generation_status: "FAILED" as const,
    };
  }
  return {
    headline: (input.headline ?? "").trim() || null,
    caption: (input.caption ?? "").trim() || null,
    cta: (input.cta ?? "").trim() || null,
    creative_version_id: input.versionId ?? null,
    rendered_media_id: input.finalAssetId ?? null,
    asset_id: input.finalAssetId ?? null,
    generation_status: "MEDIA_READY" as const,
  };
}

/**
 * Update the onboarding_preview_items row linked to a creative project.
 * No-op when the project is not part of a free onboarding preview.
 */
export async function writeBackOnboardingPreviewItem(
  database: SupabaseClient,
  input: PreviewWriteBackInput,
): Promise<PreviewWriteBackResult> {
  const patch = buildPreviewWriteBackPatch(input);
  const { data, error } = await database
    .from("onboarding_preview_items")
    .update(patch)
    .eq("project_id", input.projectId)
    .in("access_state", ["FREE_PREVIEW", "UNLOCKED"])
    .select("id")
    .maybeSingle();
  if (error) {
    console.warn("onboarding_preview_writeback_failed", {
      projectId: input.projectId,
      message: error.message,
    });
    return { updated: false };
  }
  if (!data?.id) return { updated: false };
  return { updated: true, previewItemId: data.id };
}

/**
 * Prefer final creative data over plan seeds when hydrating a free preview card.
 */
export function preferFinalPreviewCopy(input: {
  generationStatus?: string | null;
  itemHeadline?: string | null;
  itemCaption?: string | null;
  itemCta?: string | null;
  versionHeadline?: string | null;
  versionCaption?: string | null;
  versionCta?: string | null;
}): {
  headline: string | null;
  caption: string | null;
  cta: string | null;
  isFinal: boolean;
} {
  const final =
    input.generationStatus === "MEDIA_READY" ||
    input.generationStatus === "COMPLETE" ||
    Boolean(input.versionHeadline?.trim());
  if (!final) {
    return {
      headline: input.itemHeadline ?? null,
      caption: input.itemCaption ?? null,
      cta: input.itemCta ?? null,
      isFinal: false,
    };
  }
  return {
    headline:
      input.versionHeadline?.trim() ||
      input.itemHeadline?.trim() ||
      null,
    caption:
      input.versionCaption?.trim() ||
      input.itemCaption?.trim() ||
      null,
    cta: input.versionCta?.trim() || input.itemCta?.trim() || null,
    isFinal: true,
  };
}

/**
 * Customer-facing loading label while a free-preview post is in flight.
 * Never expose worker/job terminology.
 */
export function previewLoadingLabel(input: {
  format?: string | null;
  contentPillar?: string | null;
  creativeFormat?: string | null;
  visualTreatmentLabel?: string | null;
  generationStatus?: string | null;
  projectStatus?: string | null;
}): string {
  const gen = (input.generationStatus ?? "").toUpperCase();
  const project = (input.projectStatus ?? "").toUpperCase();

  // Map real backend phases to human stages (approximate is fine).
  if (gen === "MEDIA_READY" || gen === "COMPLETE" || project === "READY")
    return "Finalising…";
  if (
    gen.includes("MEDIA") ||
    gen.includes("IMAGE") ||
    gen.includes("RENDER") ||
    project.includes("GENERATING")
  )
    return "Designing your post…";
  if (gen.includes("COPY") || gen.includes("CAPTION") || gen.includes("TEXT"))
    return "Writing your message…";

  if (input.visualTreatmentLabel?.trim())
    return `Creating ${input.visualTreatmentLabel.trim().toLowerCase()}…`;
  const format = (input.creativeFormat ?? input.format ?? "").toLowerCase();
  const pillar = (input.contentPillar ?? "").toLowerCase();
  if (
    format.includes("screenshot") ||
    format.includes("product") ||
    pillar.includes("product") ||
    pillar.includes("spotlight")
  )
    return "Using your product imagery…";
  if (
    format.includes("carousel") ||
    format.includes("checklist") ||
    format.includes("process") ||
    pillar.includes("education") ||
    pillar.includes("tip")
  )
    return "Writing your carousel…";
  if (
    format.includes("comparison") ||
    format.includes("benefit") ||
    pillar.includes("comparison") ||
    pillar.includes("benefit") ||
    pillar.includes("promot")
  )
    return "Finding the strongest angle…";
  return "Applying your brand style…";
}
