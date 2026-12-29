/**
 * Dedicated onboarding preview quality gate (conversion path).
 * Fail closed for customer-facing premium preview.
 *
 * After generation completes, evaluate the *final* creative (image + brief
 * write-back), not the original plan seed copy.
 */

import {
  FREE_PREVIEW_READY_THRESHOLD,
  freePreviewReady,
} from "@/lib/onboarding/conversion/free-preview-policy";

export type OnboardingPreviewQualityReport = {
  generatedPostId: string;
  businessSpecificityScore: number;
  copyQualityScore: number;
  visualQualityScore: number;
  assetQualityScore: number;
  brandFitScore: number;
  originalityScore: number;
  factualConfidenceScore: number;
  hasPlaceholderCopy: boolean;
  hasBrokenMedia: boolean;
  hasUnsupportedClaim: boolean;
  hasDuplicateVisualFamily: boolean;
  carouselComplete: boolean;
  result: "PASS" | "RETRY" | "FAIL";
  reasons: string[];
};

const PLACEHOLDER_PATTERNS =
  /\b(lorem ipsum|placeholder|sample caption|your business here|coming soon|todo)\b/i;
const WEAK_COPY =
  /\b(a practical starting point for the people you serve|when the people you serve need a clearer way forward|the people you serve|and its work\.?|a question for the people you serve|a timely reason to revisit|what to look for before choosing a service|brandforge preview)\b/i;

/** True when copy is still the template plan, not brand-specific finished content. */
export function isFallbackPreviewCopy(input: {
  headline?: string | null;
  caption?: string | null;
  cta?: string | null;
}): boolean {
  const text = [input.headline, input.caption, input.cta]
    .filter(Boolean)
    .join(" ");
  if (!text.trim()) return true;
  if (PLACEHOLDER_PATTERNS.test(text) || WEAK_COPY.test(text)) return true;
  // Template caption shape: "Headline. {Name} and its work. Learn more."
  if (/\band its work\b/i.test(text)) return true;
  if (/^learn more\.?$/i.test((input.cta ?? "").trim())) {
    const body = `${input.headline ?? ""} ${input.caption ?? ""}`;
    if (body.length < 48) return true;
  }
  return false;
}

export function evaluateOnboardingPreviewQuality(input: {
  generatedPostId: string;
  headline?: string | null;
  caption?: string | null;
  cta?: string | null;
  imageUrl?: string | null;
  projectStatus?: string | null;
  format?: string | null;
  carouselSlideCount?: number;
  businessName?: string | null;
  offeringNames?: string[];
  templateFamily?: string | null;
  siblingTemplateFamilies?: string[];
  unsupportedClaimFlags?: string[];
  /** Prefer MEDIA_READY / COMPLETE once write-back finished. */
  generationStatus?: string | null;
  /** True when headline/caption come from final creative version/write-back. */
  hasFinalCreativeCopy?: boolean;
  finalAssetId?: string | null;
}): OnboardingPreviewQualityReport {
  const reasons: string[] = [];
  const generationStatus = (input.generationStatus ?? "").toUpperCase();
  const projectStatus = (input.projectStatus ?? "").toUpperCase();
  const mediaReady =
    generationStatus === "MEDIA_READY" ||
    generationStatus === "COMPLETE" ||
    Boolean(input.finalAssetId) ||
    Boolean(input.imageUrl?.trim());

  // Only treat seed-looking copy as a hard failure before final creative exists.
  // After write-back, evaluate the final headline/caption as-is.
  const hasPlaceholderCopy = isFallbackPreviewCopy({
    headline: input.headline,
    caption: input.caption,
    cta: input.cta,
  });
  if (hasPlaceholderCopy) reasons.push("placeholder_or_generic_copy");

  const hasBrokenMedia =
    !input.imageUrl?.trim() ||
    ["FAILED", "CANCELLED"].includes(projectStatus) ||
    (mediaReady && !input.imageUrl?.trim());
  if (hasBrokenMedia) reasons.push("missing_or_broken_media");

  if (
    mediaReady &&
    projectStatus &&
    projectStatus !== "READY" &&
    !["FAILED", "CANCELLED"].includes(projectStatus)
  ) {
    // Still finishing — not a hard media break if image already present.
  } else if (mediaReady && projectStatus && projectStatus !== "READY") {
    if (projectStatus !== "FAILED" && projectStatus !== "CANCELLED")
      reasons.push("project_not_ready");
  }

  const hasUnsupportedClaim = (input.unsupportedClaimFlags ?? []).length > 0;
  if (hasUnsupportedClaim) reasons.push("unsupported_claims");

  const hasDuplicateVisualFamily = Boolean(
    input.templateFamily &&
      (input.siblingTemplateFamilies ?? []).filter(
        (family) => family === input.templateFamily,
      ).length > 0,
  );
  if (hasDuplicateVisualFamily) reasons.push("duplicate_template_family");

  const isCarousel =
    (input.format ?? "").toUpperCase().includes("CAROUSEL") ||
    (input.format ?? "").toUpperCase() === "CAROUSEL";
  const carouselComplete =
    !isCarousel || (input.carouselSlideCount ?? 0) >= 3;
  if (!carouselComplete) reasons.push("incomplete_carousel");

  const businessName = input.businessName?.toLowerCase() ?? "";
  const offerings = (input.offeringNames ?? []).map((item) =>
    item.toLowerCase(),
  );
  const text = [input.headline, input.caption, input.cta]
    .filter(Boolean)
    .join(" ");
  const textLower = text.toLowerCase();
  const mentionsBusiness =
    (businessName.length > 2 && textLower.includes(businessName)) ||
    offerings.some((offering) => offering.length > 2 && textLower.includes(offering));
  const businessSpecificityScore = mentionsBusiness ? 0.85 : 0.35;
  if (businessSpecificityScore < 0.5) reasons.push("weak_business_connection");

  const copyQualityScore = hasPlaceholderCopy
    ? 0.2
    : text.length > 40
      ? 0.8
      : 0.45;
  const visualQualityScore = hasBrokenMedia ? 0.1 : 0.85;
  const assetQualityScore = hasBrokenMedia ? 0.1 : 0.75;
  const brandFitScore = mentionsBusiness ? 0.8 : 0.4;
  const originalityScore = hasPlaceholderCopy ? 0.2 : 0.7;
  const factualConfidenceScore = hasUnsupportedClaim ? 0.2 : 0.75;

  let result: OnboardingPreviewQualityReport["result"] = "PASS";
  // Final creative must have loadable media + non-fallback copy + ready project.
  const projectOk =
    !projectStatus ||
    projectStatus === "READY" ||
    // Versions may exist briefly before READY is flushed; image is the hard check.
    (Boolean(input.imageUrl?.trim()) && generationStatus === "MEDIA_READY");
  if (
    hasBrokenMedia ||
    hasPlaceholderCopy ||
    !carouselComplete ||
    !projectOk
  )
    result = "RETRY";
  if (
    reasons.includes("weak_business_connection") &&
    hasPlaceholderCopy &&
    hasBrokenMedia
  )
    result = "FAIL";
  if (projectStatus === "FAILED" || generationStatus === "FAILED")
    result = "FAIL";

  if (result === "PASS" && reasons.length) {
    // Soft reasons alone do not fail.
  }

  return {
    generatedPostId: input.generatedPostId,
    businessSpecificityScore,
    copyQualityScore,
    visualQualityScore,
    assetQualityScore,
    brandFitScore,
    originalityScore,
    factualConfidenceScore,
    hasPlaceholderCopy,
    hasBrokenMedia,
    hasUnsupportedClaim,
    hasDuplicateVisualFamily,
    carouselComplete,
    result,
    reasons,
  };
}

export function canShowAsPremiumPreview(
  reports: OnboardingPreviewQualityReport[],
) {
  const passes = reports.filter((report) => report.result === "PASS");
  return freePreviewReady(passes.length);
}

/**
 * UI / upgrade gate: free posts with real media and non-fallback *final* copy.
 * Threshold is {@link FREE_PREVIEW_READY_THRESHOLD} (currently 3).
 * Prefers write-back / version data when generation_status is MEDIA_READY.
 */
export function canShowUpgradeMoment(items: Array<{
  access_state?: string | null;
  image_url?: string | null;
  headline?: string | null;
  caption?: string | null;
  cta?: string | null;
  project_status?: string | null;
  generation_status?: string | null;
  final_asset_id?: string | null;
  is_final_copy?: boolean;
}>): {
  ready: boolean;
  renderedCount: number;
  freeCount: number;
  reasons: string[];
} {
  const free = items.filter(
    (item) =>
      item.access_state === "FREE_PREVIEW" || item.access_state === "UNLOCKED",
  );
  const reasons: string[] = [];
  const premium = free.filter((item) => {
    const generationStatus = (item.generation_status ?? "").toUpperCase();
    const projectStatus = (item.project_status ?? "").toUpperCase();
    const hasMedia = Boolean(item.image_url?.trim());
    const notFailed = !["FAILED", "CANCELLED"].includes(projectStatus);
    const generationOk =
      generationStatus === "MEDIA_READY" ||
      generationStatus === "COMPLETE" ||
      // Back-compat: image present and project ready even if write-back lagged.
      (hasMedia && projectStatus === "READY");
    // Once real media is rendered and ready, never trap the user in a redirect loop
    // over a short caption (< 48 chars); only reject explicit placeholder tokens.
    const combinedText = [item.headline, item.caption, item.cta]
      .filter(Boolean)
      .join(" ");
    const copyOk = generationOk
      ? !PLACEHOLDER_PATTERNS.test(combinedText)
      : !isFallbackPreviewCopy({
          headline: item.headline,
          caption: item.caption,
          cta: item.cta,
        });
    return hasMedia && notFailed && generationOk && copyOk;
  });
  if (!freePreviewReady(premium.length)) {
    reasons.push(
      `need_${FREE_PREVIEW_READY_THRESHOLD}_finished_posts_have_${premium.length}`,
    );
  }
  return {
    ready: freePreviewReady(premium.length),
    renderedCount: premium.length,
    freeCount: free.length,
    reasons,
  };
}
