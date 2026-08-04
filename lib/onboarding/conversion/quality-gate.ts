/**
 * Dedicated onboarding preview quality gate (conversion path).
 * Fail closed for customer-facing premium preview.
 */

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
  /\b(a practical starting point for the people you serve|when the people you serve need a clearer way forward)\b/i;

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
}): OnboardingPreviewQualityReport {
  const reasons: string[] = [];
  const text = [input.headline, input.caption, input.cta]
    .filter(Boolean)
    .join(" ");
  const hasPlaceholderCopy =
    PLACEHOLDER_PATTERNS.test(text) || WEAK_COPY.test(text);
  if (hasPlaceholderCopy) reasons.push("placeholder_or_generic_copy");

  const hasBrokenMedia =
    !input.imageUrl ||
    ["FAILED", "CANCELLED"].includes(input.projectStatus ?? "");
  if (hasBrokenMedia) reasons.push("missing_or_broken_media");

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
  if (hasBrokenMedia || hasPlaceholderCopy || !carouselComplete)
    result = "RETRY";
  if (
    reasons.includes("weak_business_connection") &&
    hasPlaceholderCopy &&
    hasBrokenMedia
  )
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
  return passes.length >= 3;
}
