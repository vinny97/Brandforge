import type { CreativeFormat } from "./types";

export type VarietyCandidate = {
  creativeFormat: CreativeFormat;
  templateId?: string;
  assetIds?: string[];
  visualSubject?: string;
};
export type VarietyHistory = VarietyCandidate[];

export function scoreCreativeVariety(
  candidate: VarietyCandidate,
  history: VarietyHistory,
) {
  const formatUses = history.filter(
    (item) => item.creativeFormat === candidate.creativeFormat,
  ).length;
  const templateUses = candidate.templateId
    ? history.filter((item) => item.templateId === candidate.templateId).length
    : 0;
  const assetUses =
    candidate.assetIds?.reduce(
      (total, assetId) =>
        total +
        history.filter((item) => item.assetIds?.includes(assetId)).length,
      0,
    ) ?? 0;
  return Math.max(
    0,
    1 - formatUses * 0.35 - templateUses * 0.2 - assetUses * 0.1,
  );
}

export function validateCreativeMix(plan: VarietyCandidate[]) {
  const issues: string[] = [];
  const typography = plan.filter(
    (item) => item.creativeFormat === "typography",
  ).length;
  if (plan.length >= 3 && typography / plan.length > 0.34)
    issues.push("TYPOGRAPHY_OVER_REPRESENTED");
  for (const format of new Set(plan.map((item) => item.creativeFormat)))
    if (plan.filter((item) => item.creativeFormat === format).length > 2)
      issues.push("FORMAT_REPETITION_LIMIT");
  return { valid: issues.length === 0, issues };
}
