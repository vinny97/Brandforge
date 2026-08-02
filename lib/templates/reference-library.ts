export const REFERENCE_STATUSES = [
  "IMPORTED",
  "CLASSIFIED",
  "CLUSTERED",
  "SHORTLISTED",
  "APPROVED_FOR_REBUILD",
  "REJECTED",
  "CONVERTED",
  "ARCHIVED",
] as const;
export type ReferenceStatus = (typeof REFERENCE_STATUSES)[number];

export type AuditedReferenceRecord = {
  path: string;
  filename: string;
  width: number | null;
  height: number | null;
  format: string | null;
  dominantColours: string[];
  likelyCategory: string;
  likelyIndustry: string;
  imageSlots: number;
  textHierarchy: string;
  supportsNoImage: boolean;
  complexity: "LOW" | "MEDIUM" | "HIGH";
  duplicateGroup: string | null;
  designFamily: string;
  rebuildDifficulty: "LOW" | "MEDIUM" | "HIGH";
  recommendation:
    | "REBUILD_NOW"
    | "ART_DIRECTION_ONLY"
    | "DUPLICATE"
    | "LOW_QUALITY"
    | "UNSUPPORTED"
    | "NEEDS_REVIEW";
  sourceCategory: string;
};

export type ReferenceImportRecord = {
  source_type: "LOCAL_REFERENCE_LIBRARY";
  source_label: string;
  source_path: string;
  original_width: number | null;
  original_height: number | null;
  mime_type: "image/png" | "image/jpeg" | "image/webp" | null;
  industry_hint: string;
  business_model_hint: string;
  reference_family: string;
  layout_type: string;
  uses_product: boolean;
  uses_person: boolean;
  uses_before_after: boolean;
  uses_comparison: boolean;
  uses_testimonial: boolean;
  uses_price: boolean;
  uses_callouts: boolean;
  uses_logo: boolean;
  text_density: number;
  image_count: number;
  quality_score: number;
  reusability_score: number;
  risk_score: number;
  copyright_risk: number;
  rebuild_priority: number;
  status: ReferenceStatus;
  analysis: Record<string, unknown>;
};

const clampScore = (value: number) =>
  Math.max(0, Math.min(100, Math.round(value)));

function mimeType(format: string | null): ReferenceImportRecord["mime_type"] {
  if (format === "png") return "image/png";
  if (format === "jpeg" || format === "jpg") return "image/jpeg";
  if (format === "webp") return "image/webp";
  return null;
}

function normalizedTag(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 64);
}

function businessModelFor(industry: string) {
  const value = industry.toLowerCase();
  if (value.includes("saas")) return "saas";
  if (value.includes("food") || value.includes("drink")) return "hospitality";
  if (value.includes("beauty") || value.includes("wellness"))
    return "health_wellness";
  if (value.includes("retail") || value.includes("consumer"))
    return "ecommerce";
  return "other";
}

function textDensity(record: AuditedReferenceRecord) {
  if (/proof points|checklist|comparison/i.test(record.textHierarchy)) return 4;
  if (/quote/i.test(record.textHierarchy)) return 3;
  return record.supportsNoImage ? 3 : 2;
}

export function tagsForAuditedReference(record: AuditedReferenceRecord) {
  const tags = new Set([
    normalizedTag(record.designFamily),
    normalizedTag(record.likelyCategory),
    normalizedTag(record.sourceCategory),
    normalizedTag(businessModelFor(record.likelyIndustry)),
  ]);
  if (record.duplicateGroup) tags.add("exact_duplicate");
  if (/before/i.test(record.designFamily)) tags.add("before_after");
  if (/comparison/i.test(record.designFamily)) tags.add("comparison");
  if (/proof|quote|testimonial/i.test(record.designFamily)) tags.add("proof");
  if (/offer|sale/i.test(record.designFamily)) tags.add("offer");
  return [...tags].filter(Boolean).sort();
}

export function importRecordForAuditedReference(
  record: AuditedReferenceRecord,
): ReferenceImportRecord {
  const recommendationPriority = {
    REBUILD_NOW: 82,
    NEEDS_REVIEW: 68,
    ART_DIRECTION_ONLY: 38,
    UNSUPPORTED: 18,
    LOW_QUALITY: 12,
    DUPLICATE: 4,
  } as const;
  const family = record.designFamily.toLowerCase();
  const hasHighRiskProof = /before|comparison|proof/.test(family);
  const quality =
    (record.width &&
    record.height &&
    Math.min(record.width, record.height) >= 720
      ? 75
      : 45) +
    (record.complexity === "LOW" ? 15 : record.complexity === "MEDIUM" ? 8 : 0);
  const reusability =
    record.recommendation === "REBUILD_NOW"
      ? 86
      : record.recommendation === "NEEDS_REVIEW"
        ? 72
        : record.recommendation === "DUPLICATE"
          ? 10
          : 42;
  return {
    source_type: "LOCAL_REFERENCE_LIBRARY",
    source_label: record.filename,
    source_path: record.path,
    original_width: record.width,
    original_height: record.height,
    mime_type: mimeType(record.format),
    industry_hint: record.likelyIndustry,
    business_model_hint: businessModelFor(record.likelyIndustry),
    reference_family: normalizedTag(record.designFamily),
    layout_type: normalizedTag(record.textHierarchy),
    uses_product: /product|menu|offer|launch/i.test(family),
    uses_person: /testimonial|before|after|quote/.test(family),
    uses_before_after: /before/.test(family),
    uses_comparison: /comparison/.test(family),
    uses_testimonial: /proof|quote|testimonial/.test(family),
    uses_price: /offer|sale|comparison/.test(family),
    uses_callouts: /benefit|comparison|offer/.test(family),
    uses_logo: false,
    text_density: textDensity(record),
    image_count: record.supportsNoImage ? 0 : Math.max(1, record.imageSlots),
    quality_score: clampScore(quality),
    reusability_score: clampScore(reusability),
    risk_score: hasHighRiskProof ? 72 : /offer/.test(family) ? 45 : 20,
    // We do not have source licences for this library. It is art direction only.
    copyright_risk: 100,
    rebuild_priority: recommendationPriority[record.recommendation],
    status: record.recommendation === "DUPLICATE" ? "CLUSTERED" : "CLASSIFIED",
    analysis: {
      sourceCategory: record.sourceCategory,
      dominantColours: record.dominantColours,
      textHierarchy: record.textHierarchy,
      complexity: record.complexity,
      rebuildDifficulty: record.rebuildDifficulty,
      recommendation: record.recommendation,
      duplicateGroup: record.duplicateGroup,
    },
  };
}
