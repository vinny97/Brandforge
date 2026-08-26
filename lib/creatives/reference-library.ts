export type CreativeReference = {
  id: string;
  source: "PREDIS_REFERENCE" | "MANUAL_UPLOAD" | "COMPETITOR_REFERENCE" | "INTERNAL_REFERENCE" | "OTHER_LIBRARY";
  businessTypes: string[];
  contentPurposes: string[];
  marketingGoals: string[];
  creativeContext: "ORGANIC_SOCIAL" | "PROMOTIONAL_SOCIAL" | "PAID_AD";
  layoutFamily: string;
  styleTags: string[];
  assetRequirements: string[];
  organicSuitabilityScore: number;
  reusabilityScore: number;
  visualQualityScore: number;
  enabled: boolean;
};

export type ReferenceResolution = {
  reference: CreativeReference;
  score: number;
  reasons: string[];
};

const matches = (values: string[], expected: string) =>
  values.some((value) => value.toLowerCase() === expected.toLowerCase());

/** Ranks references as inspiration only; callers must still enforce licence and evidence policy. */
export function resolveCreativeReferences(input: {
  references: CreativeReference[];
  businessType: string;
  contentPurpose: string;
  marketingGoal: string;
  creativeContext: CreativeReference["creativeContext"];
  availableAssetTypes?: string[];
  recentReferenceIds?: string[];
  recentLayoutFamilies?: string[];
  limit?: number;
}): ReferenceResolution[] {
  const recentIds = new Set(input.recentReferenceIds ?? []);
  const recentLayouts = new Set(input.recentLayoutFamilies ?? []);
  return input.references
    .filter((reference) => reference.enabled && reference.creativeContext === input.creativeContext)
    .map((reference) => {
      const reasons: string[] = [];
      let score = reference.organicSuitabilityScore * 0.28 + reference.reusabilityScore * 0.2 + reference.visualQualityScore * 0.22;
      if (matches(reference.businessTypes, input.businessType)) { score += 0.16; reasons.push("business fit"); }
      if (matches(reference.contentPurposes, input.contentPurpose)) { score += 0.1; reasons.push("purpose fit"); }
      if (matches(reference.marketingGoals, input.marketingGoal)) { score += 0.04; reasons.push("goal fit"); }
      const available = new Set((input.availableAssetTypes ?? []).map((item) => item.toLowerCase()));
      if (reference.assetRequirements.every((item) => available.has(item.toLowerCase()))) { score += 0.05; reasons.push("asset compatible"); }
      if (recentIds.has(reference.id)) { score -= 0.3; reasons.push("recent reference penalty"); }
      if (recentLayouts.has(reference.layoutFamily)) { score -= 0.12; reasons.push("recent layout penalty"); }
      return { reference, score: Math.max(0, Math.min(1, score)), reasons };
    })
    .sort((left, right) => right.score - left.score)
    .slice(0, input.limit ?? 5);
}
