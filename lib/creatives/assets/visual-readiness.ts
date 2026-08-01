export const brandVisualReadinessValues = [
  "strong",
  "adequate",
  "limited",
  "insufficient",
] as const;

export type BrandVisualReadiness = (typeof brandVisualReadinessValues)[number];

export type VisualReadinessAsset = {
  approval_status: string;
  eligibility_status: string;
  do_not_use: boolean;
  width: number | null;
  height: number | null;
  type: string;
  subject_tags?: string[] | null;
  metadata?: unknown;
};

export type VisualReadinessAssessment = {
  status: BrandVisualReadiness;
  score: number;
  approvedAssetCount: number;
  highQualityAssetCount: number;
  classificationCoverage: number;
  screenshotAvailable: boolean;
  portraitReadyCount: number;
  recommendation: string | null;
};

function classification(asset: VisualReadinessAsset) {
  const metadata =
    asset.metadata && typeof asset.metadata === "object"
      ? (asset.metadata as Record<string, unknown>)
      : {};
  return String(
    metadata.classification ??
      metadata.libraryCategory ??
      asset.type ??
      "unknown",
  ).toLowerCase();
}

export function assessBrandVisualReadiness(input: {
  assets: VisualReadinessAsset[];
  businessType?: string | null;
  expectedProductOrServiceCount?: number;
  recentDuplicateCount?: number;
}): VisualReadinessAssessment {
  const approved = input.assets.filter(
    (asset) =>
      asset.approval_status === "APPROVED" &&
      asset.eligibility_status === "READY_TO_USE" &&
      !asset.do_not_use,
  );
  const highQuality = approved.filter(
    (asset) => (asset.width ?? 0) >= 1080 && (asset.height ?? 0) >= 1080,
  );
  const portraitReady = approved.filter((asset) => {
    if (!asset.width || !asset.height) return false;
    const ratio = asset.width / asset.height;
    return (
      asset.width >= 720 && asset.height >= 900 && ratio >= 0.65 && ratio <= 1
    );
  });
  const classifications = new Set(approved.map(classification));
  const screenshotAvailable = approved.some(
    (asset) =>
      asset.type === "SCREENSHOT" ||
      classification(asset).includes("screenshot"),
  );
  const productLed = /saas|software|ecommerce|product/i.test(
    input.businessType ?? "",
  );
  const productEvidence = approved.filter((asset) =>
    /product|screenshot|packag/.test(classification(asset)),
  ).length;
  let score = Math.min(40, approved.length * 8);
  score += Math.min(20, highQuality.length * 5);
  score += Math.min(15, classifications.size * 5);
  score += Math.min(15, portraitReady.length * 5);
  if (screenshotAvailable) score += 10;
  if (productLed && !productEvidence) score -= 20;
  if (
    (input.expectedProductOrServiceCount ?? 0) > 0 &&
    productEvidence < Math.min(2, input.expectedProductOrServiceCount ?? 0)
  )
    score -= 10;
  score -= Math.min(15, (input.recentDuplicateCount ?? 0) * 5);
  score = Math.max(0, Math.min(100, score));
  const status: BrandVisualReadiness =
    approved.length === 0 || score < 25
      ? "insufficient"
      : score < 50
        ? "limited"
        : score < 75
          ? "adequate"
          : "strong";
  const recommendation =
    status === "insufficient"
      ? "Upload 3–5 genuine product, service or location images before creating a product-led slideshow."
      : status === "limited"
        ? `We found only ${approved.length} usable ${approved.length === 1 ? "image" : "images"}. Add 3–5 more varied images for stronger slideshows.`
        : productLed && !screenshotAvailable
          ? "Add a clear product screenshot so feature and workflow slides can use genuine evidence."
          : null;
  return {
    status,
    score,
    approvedAssetCount: approved.length,
    highQualityAssetCount: highQuality.length,
    classificationCoverage: classifications.size,
    screenshotAvailable,
    portraitReadyCount: portraitReady.length,
    recommendation,
  };
}
