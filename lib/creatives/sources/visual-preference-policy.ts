import type { SlideshowVisualPreference } from "@/lib/creatives/settings";

export const visualPreferenceSourceTypes = [
  "customer_upload",
  "approved_website_asset",
  "product_screenshot",
  "website_capture",
  "asset_variation",
  "structured_visual",
  "licensed_stock",
  "ai_supporting_visual",
  "typography",
] as const;

export type VisualPreferenceSourceType =
  (typeof visualPreferenceSourceTypes)[number];

export const visualPreferenceWeights = {
  real_assets: {
    customer_upload: 1,
    approved_website_asset: 0.98,
    product_screenshot: 1,
    website_capture: 0.95,
    asset_variation: 0.92,
    structured_visual: 0.8,
    licensed_stock: 0.2,
    ai_supporting_visual: 0,
    typography: 0.45,
  },
  balanced: {
    customer_upload: 1,
    approved_website_asset: 0.95,
    product_screenshot: 1,
    website_capture: 0.92,
    asset_variation: 0.9,
    structured_visual: 0.88,
    licensed_stock: 0.78,
    ai_supporting_visual: 0,
    typography: 0.45,
  },
  general_images: {
    customer_upload: 0.68,
    approved_website_asset: 0.62,
    product_screenshot: 0.88,
    website_capture: 0.75,
    asset_variation: 0.7,
    structured_visual: 0.88,
    licensed_stock: 1,
    ai_supporting_visual: 0,
    typography: 0.5,
  },
} satisfies Record<
  SlideshowVisualPreference,
  Record<VisualPreferenceSourceType, number>
>;

export const visualEvidenceRequirements = [
  "none",
  "product_interface",
  "product_feature",
  "physical_product",
  "business_location",
  "founder_or_employee",
  "customer_identity",
  "testimonial",
  "case_study",
  "business_result",
  "price_or_offer",
  "before_after",
  "certification_or_partnership",
  "event_attendance",
  "location_claim",
] as const;

export type VisualEvidenceRequirement =
  (typeof visualEvidenceRequirements)[number];

export type VisualPreferenceCandidate = {
  id: string;
  sourceType: VisualPreferenceSourceType;
  baseScore: number;
  approvalStatus?: "PENDING" | "APPROVED" | "REJECTED" | "ARCHIVED";
  excluded?: boolean;
  evidenceKinds?: VisualEvidenceRequirement[];
  width?: number | null;
  height?: number | null;
  licenceName?: string | null;
  licenceUrl?: string | null;
  semanticRelevance?: number;
  stale?: boolean;
  sensitive?: boolean;
  duplicateWithoutPurpose?: boolean;
  metadata?: Record<string, unknown>;
};

export type VisualPreferenceRejectionReason =
  | "unapproved"
  | "excluded"
  | "evidence_not_met"
  | "stock_disabled"
  | "ai_disabled"
  | "too_small"
  | "licence_missing"
  | "duplicate_without_purpose"
  | "not_semantically_relevant"
  | "stale_for_claim"
  | "sensitive_or_unsuitable";

export type WeightedVisualCandidate = VisualPreferenceCandidate & {
  preferenceWeight: number;
  businessTypeWeight: number;
  weightedScore: number;
  evidenceOverride: boolean;
};

function isStoredAsset(type: VisualPreferenceSourceType) {
  return [
    "customer_upload",
    "approved_website_asset",
    "product_screenshot",
    "website_capture",
    "asset_variation",
  ].includes(type);
}

function businessTypeWeight(
  businessType: string | null | undefined,
  sourceType: VisualPreferenceSourceType,
) {
  const category = (businessType ?? "").toLowerCase();
  if (/saas|software|app|technology/.test(category)) {
    if (["product_screenshot", "website_capture"].includes(sourceType))
      return 1.12;
    if (sourceType === "structured_visual") return 1.06;
  }
  if (/ecommerce|retail|product|shop/.test(category)) {
    if (
      ["customer_upload", "approved_website_asset", "asset_variation"].includes(
        sourceType,
      )
    )
      return 1.1;
    if (sourceType === "licensed_stock") return 0.88;
  }
  if (/local|restaurant|salon|venue|hospitality/.test(category)) {
    if (["customer_upload", "approved_website_asset"].includes(sourceType))
      return 1.12;
    if (sourceType === "licensed_stock") return 0.85;
  }
  if (/consult|service|agency|coach/.test(category)) {
    if (
      [
        "customer_upload",
        "structured_visual",
        "approved_website_asset",
      ].includes(sourceType)
    )
      return 1.06;
  }
  return 1;
}

export function preferenceWeightForSource(input: {
  preference: SlideshowVisualPreference;
  sourceType: VisualPreferenceSourceType;
  aiAllowed: boolean;
}) {
  if (input.sourceType !== "ai_supporting_visual")
    return visualPreferenceWeights[input.preference][input.sourceType];
  if (!input.aiAllowed) return 0;
  return input.preference === "real_assets"
    ? 0.3
    : input.preference === "balanced"
      ? 0.65
      : 0.85;
}

export function visualCandidateRejectionReason(input: {
  candidate: VisualPreferenceCandidate;
  evidenceRequirement: VisualEvidenceRequirement;
  stockAllowed: boolean;
  aiAllowed: boolean;
  minimumWidth?: number;
  minimumHeight?: number;
}): VisualPreferenceRejectionReason | null {
  const candidate = input.candidate;
  if (
    isStoredAsset(candidate.sourceType) &&
    candidate.approvalStatus !== "APPROVED"
  )
    return "unapproved";
  if (candidate.excluded) return "excluded";
  if (
    input.evidenceRequirement !== "none" &&
    !(candidate.evidenceKinds ?? []).includes(input.evidenceRequirement)
  )
    return "evidence_not_met";
  if (candidate.sourceType === "licensed_stock" && !input.stockAllowed)
    return "stock_disabled";
  if (candidate.sourceType === "ai_supporting_visual" && !input.aiAllowed)
    return "ai_disabled";
  if (
    isStoredAsset(candidate.sourceType) &&
    ((candidate.width ?? 0) < (input.minimumWidth ?? 600) ||
      (candidate.height ?? 0) < (input.minimumHeight ?? 600))
  )
    return "too_small";
  if (
    candidate.sourceType === "licensed_stock" &&
    (!candidate.licenceName || !candidate.licenceUrl)
  )
    return "licence_missing";
  if (candidate.duplicateWithoutPurpose) return "duplicate_without_purpose";
  if ((candidate.semanticRelevance ?? 1) < 0.45)
    return "not_semantically_relevant";
  if (candidate.stale) return "stale_for_claim";
  if (candidate.sensitive) return "sensitive_or_unsuitable";
  return null;
}

export function applyVisualPreferencePolicy(input: {
  candidates: VisualPreferenceCandidate[];
  preference: SlideshowVisualPreference;
  evidenceRequirement: VisualEvidenceRequirement;
  stockAllowed: boolean;
  aiAllowed: boolean;
  businessType?: string | null;
  minimumWidth?: number;
  minimumHeight?: number;
}) {
  const rejected: Array<{
    candidate: VisualPreferenceCandidate;
    reason: VisualPreferenceRejectionReason;
  }> = [];
  const eligible: WeightedVisualCandidate[] = [];

  // Evidence and safety eligibility is intentionally resolved before preference.
  for (const candidate of input.candidates) {
    const reason = visualCandidateRejectionReason({
      candidate,
      evidenceRequirement: input.evidenceRequirement,
      stockAllowed: input.stockAllowed,
      aiAllowed: input.aiAllowed,
      minimumWidth: input.minimumWidth,
      minimumHeight: input.minimumHeight,
    });
    if (reason) {
      rejected.push({ candidate, reason });
      continue;
    }
    const preferenceWeight = preferenceWeightForSource({
      preference: input.preference,
      sourceType: candidate.sourceType,
      aiAllowed: input.aiAllowed,
    });
    const categoryWeight = businessTypeWeight(
      input.businessType,
      candidate.sourceType,
    );
    eligible.push({
      ...candidate,
      preferenceWeight,
      businessTypeWeight: categoryWeight,
      weightedScore: Math.min(
        1,
        Math.max(0, candidate.baseScore * preferenceWeight * categoryWeight),
      ),
      evidenceOverride: input.evidenceRequirement !== "none",
    });
  }
  eligible.sort(
    (left, right) =>
      right.weightedScore - left.weightedScore ||
      left.id.localeCompare(right.id),
  );
  return { eligible, rejected, selected: eligible[0] ?? null };
}
