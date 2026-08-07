/**
 * BusinessContentReadiness — gate free onboarding preview generation.
 *
 * Firecrawl finds evidence → Gemini synthesises → this gate decides whether
 * BrandForge understands the business well enough to generate content.
 */

import {
  isBrandReadyForContentPreview,
  meaningfulOfferingCandidates,
  validateBusinessDescription,
} from "./synthesis";

export type BusinessContentReadinessCriterion =
  | "business_name"
  | "meaningful_description"
  | "clear_offering"
  | "business_classification"
  | "content_evidence"
  | "safe_visual_route"
  | "non_generic_audience";

export type BusinessContentReadiness = {
  ready: boolean;
  reasons: string[];
  missing: BusinessContentReadinessCriterion[];
  checks: Record<BusinessContentReadinessCriterion, boolean>;
  confidence: number;
  /** Customer-facing prompt when we need a quick correction. */
  needsQuickCheck: boolean;
  quickCheckFields: Array<"description" | "offerings" | "audience" | "category">;
};

const GENERIC_DESCRIPTION =
  /^(?:helping people succeed|a business providing innovative solutions|innovative solutions for modern businesses|we help businesses grow|your partner in success|quality you can trust)[.!]?$/i;

const WEAK_DESCRIPTION_SHAPE =
  /\b(?:and its work|the people you serve|helping people succeed|providing innovative solutions|your one[- ]stop shop for all your needs)\b/i;

/**
 * Evaluate whether BrandForge understands the business well enough for
 * free onboarding preview posts.
 */
export function evaluateBusinessContentReadiness(input: {
  name?: string | null;
  shortDescription?: string | null;
  targetAudience?: string | null;
  industry?: string | null;
  businessType?: string | null;
  businessModel?: string | null;
  offerings?: string[];
  /** Pages / sources scanned during research. */
  evidencePageCount?: number;
  /** Structured extraction confidence 0–1 when available. */
  extractionConfidence?: number | null;
  /** Profile synthesis confidence 0–1 when available. */
  profileConfidence?: number | null;
  /** Visual route is safe when we have approved assets, stock, or AI fallback. */
  hasSafeVisualRoute?: boolean;
}): BusinessContentReadiness {
  const base = isBrandReadyForContentPreview({
    name: input.name,
    shortDescription: input.shortDescription,
    targetAudience: input.targetAudience,
    industry: input.industry,
    businessType: input.businessType,
    offerings: input.offerings,
  });

  const name = (input.name ?? "").trim();
  const offerings = meaningfulOfferingCandidates(input.offerings ?? []);
  const hasCategory = Boolean(
    input.industry?.trim() ||
      input.businessType?.trim() ||
      input.businessModel?.trim(),
  );
  const description = (input.shortDescription ?? "").trim();
  const descriptionCheck = validateBusinessDescription({
    description,
    hasOfferingEvidence: offerings.length > 0 || hasCategory,
  });
  const descriptionOk =
    descriptionCheck.valid &&
    !GENERIC_DESCRIPTION.test(description) &&
    !WEAK_DESCRIPTION_SHAPE.test(description);

  const audience = (input.targetAudience ?? "").trim();
  const audienceOk =
    audience.length >= 4 &&
    !/^(?:the people you serve|people you serve|customers|users|everyone|people|businesses|clients|our customers|your customers)$/i.test(
      audience,
    );

  const classificationOk = hasCategory;
  const offeringOk = offerings.length > 0 || hasCategory;
  // Content evidence: multi-page scan or explicit offerings/description.
  const evidencePages = input.evidencePageCount ?? 0;
  const contentEvidenceOk =
    evidencePages >= 1 ||
    offerings.length > 0 ||
    (descriptionOk && classificationOk);

  // Onboarding always has stock/AI fallbacks; only fail closed when explicitly false.
  const visualOk = input.hasSafeVisualRoute !== false;

  const checks: Record<BusinessContentReadinessCriterion, boolean> = {
    business_name: name.length >= 2,
    meaningful_description: descriptionOk,
    clear_offering: offeringOk,
    business_classification: classificationOk,
    content_evidence: contentEvidenceOk,
    safe_visual_route: visualOk,
    non_generic_audience: audienceOk,
  };

  const missing = (
    Object.entries(checks) as Array<[BusinessContentReadinessCriterion, boolean]>
  )
    .filter(([, ok]) => !ok)
    .map(([key]) => key);

  const reasons = [
    ...base.reasons,
    ...(!descriptionOk && description
      ? (["generic_or_weak_description"] as const)
      : []),
    ...(!classificationOk ? (["missing_classification"] as const) : []),
    ...(!contentEvidenceOk ? (["insufficient_content_evidence"] as const) : []),
    ...(!visualOk ? (["unsafe_visual_route"] as const) : []),
  ];

  let confidence =
    typeof input.profileConfidence === "number" &&
    Number.isFinite(input.profileConfidence)
      ? input.profileConfidence
      : descriptionOk && offeringOk && audienceOk
        ? 0.7
        : 0.35;
  if (typeof input.extractionConfidence === "number") {
    confidence = Math.min(
      1,
      confidence * 0.7 + Math.max(0, input.extractionConfidence) * 0.3,
    );
  }
  if (missing.length) confidence = Math.min(confidence, 0.45);
  if (!missing.length && evidencePages >= 3)
    confidence = Math.max(confidence, 0.6);

  const ready =
    base.ready &&
    checks.business_name &&
    checks.meaningful_description &&
    checks.clear_offering &&
    checks.business_classification &&
    checks.content_evidence &&
    checks.safe_visual_route &&
    checks.non_generic_audience;

  const quickCheckFields: BusinessContentReadiness["quickCheckFields"] = [];
  if (!checks.meaningful_description) quickCheckFields.push("description");
  if (!checks.clear_offering) quickCheckFields.push("offerings");
  if (!checks.non_generic_audience) quickCheckFields.push("audience");
  if (!checks.business_classification) quickCheckFields.push("category");

  return {
    ready,
    reasons: [...new Set(reasons)],
    missing,
    checks,
    confidence: Math.max(0, Math.min(1, confidence)),
    needsQuickCheck: !ready,
    quickCheckFields,
  };
}
