import type { CreativeFormat } from "./types";
import type { PlatformOutputFormat } from "@/lib/creatives/platform-output";

export type { PlatformOutputFormat } from "@/lib/creatives/platform-output";

export type VarietyCandidate = {
  creativeFormat: CreativeFormat;
  platformOutputFormat?: PlatformOutputFormat;
  narrativeType?: string;
  templateId?: string;
  assetIds?: string[];
  visualSubject?: string;
  contentPillar?: string;
  hookStyle?: string;
  ctaType?: string;
  usesAiVisual?: boolean;
  usesScreenshot?: boolean;
  slideSourceMix?: string;
};
export type VarietyHistory = VarietyCandidate[];

export type PlanVarietyAssignment = Required<
  Pick<
    VarietyCandidate,
    | "creativeFormat"
    | "platformOutputFormat"
    | "narrativeType"
    | "contentPillar"
    | "hookStyle"
    | "ctaType"
  >
> & { index: number };

export type CreativeVarietyPolicy = {
  maxSameCreativeFormat: number;
  maxSameNarrative: number;
  maxSameHookStyle: number;
  maxSameCtaType: number;
  maxSameAsset: number;
  maxSameTemplate: number;
  maxTypographyRatio: number;
};

export const defaultCreativeVarietyPolicy: CreativeVarietyPolicy = {
  maxSameCreativeFormat: 2,
  maxSameNarrative: 2,
  maxSameHookStyle: 2,
  maxSameCtaType: 2,
  maxSameAsset: 1,
  maxSameTemplate: 1,
  maxTypographyRatio: 0.34,
};

export function scoreCreativeVariety(
  candidate: VarietyCandidate,
  history: VarietyHistory,
) {
  const count = (key: keyof VarietyCandidate, value: unknown) =>
    value === undefined
      ? 0
      : history.filter((item) => item[key] === value).length;
  const formatUses = count("creativeFormat", candidate.creativeFormat);
  const templateUses = count("templateId", candidate.templateId);
  const subjectUses = count("visualSubject", candidate.visualSubject);
  const hookUses = count("hookStyle", candidate.hookStyle);
  const ctaUses = count("ctaType", candidate.ctaType);
  const assetUses =
    candidate.assetIds?.reduce(
      (total, assetId) =>
        total +
        history.filter((item) => item.assetIds?.includes(assetId)).length,
      0,
    ) ?? 0;
  return Math.max(
    0,
    1 -
      formatUses * 0.25 -
      templateUses * 0.15 -
      assetUses * 0.15 -
      subjectUses * 0.1 -
      hookUses * 0.08 -
      ctaUses * 0.05,
  );
}

function repeatedIndices(
  plan: VarietyCandidate[],
  valueFor: (candidate: VarietyCandidate) => string | undefined,
  maximum: number,
) {
  const byValue = new Map<string, number[]>();
  plan.forEach((candidate, index) => {
    const value = valueFor(candidate);
    if (!value) return;
    byValue.set(value, [...(byValue.get(value) ?? []), index]);
  });
  return [...byValue.values()].flatMap((indices) => indices.slice(maximum));
}

export function findCreativeMixConflicts(
  plan: VarietyCandidate[],
  policy: CreativeVarietyPolicy = defaultCreativeVarietyPolicy,
) {
  const conflicts: Array<{ code: string; indices: number[] }> = [];
  const typography = plan
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => item.creativeFormat === "typography")
    .map(({ index }) => index);
  const allowedTypography = Math.floor(plan.length * policy.maxTypographyRatio);
  if (typography.length > allowedTypography)
    conflicts.push({
      code: "TYPOGRAPHY_OVER_REPRESENTED",
      indices: typography.slice(allowedTypography),
    });
  const rules = [
    {
      code: "FORMAT_REPETITION_LIMIT",
      maximum: policy.maxSameCreativeFormat,
      value: (item: VarietyCandidate) => item.creativeFormat,
    },
    {
      code: "NARRATIVE_REPETITION_LIMIT",
      maximum: policy.maxSameNarrative,
      value: (item: VarietyCandidate) => item.narrativeType,
    },
    {
      code: "HOOK_REPETITION_LIMIT",
      maximum: policy.maxSameHookStyle,
      value: (item: VarietyCandidate) => item.hookStyle,
    },
    {
      code: "CTA_REPETITION_LIMIT",
      maximum: policy.maxSameCtaType,
      value: (item: VarietyCandidate) => item.ctaType,
    },
    {
      code: "TEMPLATE_REPETITION_LIMIT",
      maximum: policy.maxSameTemplate,
      value: (item: VarietyCandidate) => item.templateId,
    },
  ];
  for (const rule of rules) {
    const indices = repeatedIndices(plan, rule.value, rule.maximum);
    if (indices.length) conflicts.push({ code: rule.code, indices });
  }
  const assetIndices = new Map<string, number[]>();
  plan.forEach((candidate, index) => {
    for (const assetId of candidate.assetIds ?? [])
      assetIndices.set(assetId, [...(assetIndices.get(assetId) ?? []), index]);
  });
  const repeatedAssets = [...assetIndices.values()].flatMap((indices) =>
    indices.slice(policy.maxSameAsset),
  );
  if (repeatedAssets.length)
    conflicts.push({
      code: "ASSET_REPETITION_LIMIT",
      indices: repeatedAssets,
    });
  return conflicts;
}

export function validateCreativeMix(
  plan: VarietyCandidate[],
  policy: CreativeVarietyPolicy = defaultCreativeVarietyPolicy,
) {
  const conflicts = findCreativeMixConflicts(plan, policy);
  return {
    valid: conflicts.length === 0,
    issues: [...new Set(conflicts.map((conflict) => conflict.code))],
    conflicts,
  };
}

const creativeFormats: CreativeFormat[] = [
  "asset_led",
  "checklist",
  "process",
  "comparison",
  "quote_proof",
  "ai_supporting_visual",
];
const hookStyles = ["direct", "question", "list", "story", "contrarian"];
const ctaTypes = ["learn", "save", "reply", "visit", "book"];
const narratives = [
  "problem_solution",
  "educational_list",
  "founder_story",
  "product_walkthrough",
  "before_after",
];

function leastUsed<T extends string>(values: T[], history: string[]) {
  return [...values].sort(
    (a, b) =>
      history.filter((value) => value === a).length -
        history.filter((value) => value === b).length ||
      values.indexOf(a) - values.indexOf(b),
  )[0];
}

export function assignPlanVariety(input: {
  count: number;
  platform: "INSTAGRAM" | "FACEBOOK" | "TIKTOK" | "LINKEDIN" | "X";
  goals: string[];
  history?: VarietyHistory;
  allowedOutputFormats?: PlatformOutputFormat[];
}): PlanVarietyAssignment[] {
  const count = Math.min(7, Math.max(1, input.count));
  const history = input.history ?? [];
  const plan: PlanVarietyAssignment[] = [];
  const allowedOutputs: PlatformOutputFormat[] = input.allowedOutputFormats
    ?.length
    ? input.allowedOutputFormats
    : input.platform === "INSTAGRAM"
      ? ["single_image", "instagram_carousel"]
      : ["single_image"];
  for (let index = 0; index < count; index += 1) {
    const combined = [...history, ...plan];
    const output = leastUsed(
      allowedOutputs,
      combined
        .map((item) => item.platformOutputFormat)
        .filter((value): value is PlatformOutputFormat => Boolean(value)),
    );
    const formatCandidates =
      output === "instagram_carousel" || output === "tiktok_slideshow"
        ? (["carousel_story", "checklist", "process"] as CreativeFormat[])
        : creativeFormats;
    const creativeFormat = [...formatCandidates].sort(
      (a, b) =>
        scoreCreativeVariety({ creativeFormat: b }, combined) -
          scoreCreativeVariety({ creativeFormat: a }, combined) ||
        formatCandidates.indexOf(a) - formatCandidates.indexOf(b),
    )[0];
    const narrativeType = leastUsed(
      narratives,
      combined
        .map((item) => item.narrativeType)
        .filter((value): value is string => Boolean(value)),
    );
    const hookStyle = leastUsed(
      hookStyles,
      combined
        .map((item) => item.hookStyle)
        .filter((value): value is string => Boolean(value)),
    );
    const ctaType = leastUsed(
      ctaTypes,
      combined
        .map((item) => item.ctaType)
        .filter((value): value is string => Boolean(value)),
    );
    plan.push({
      index,
      platformOutputFormat: output,
      creativeFormat,
      narrativeType,
      contentPillar:
        input.goals[index % Math.max(1, input.goals.length)] ??
        `pillar-${index + 1}`,
      hookStyle,
      ctaType,
    });
  }
  return plan;
}

export function selectivelyReplaceConflictingAssignments(input: {
  plan: PlanVarietyAssignment[];
  replacements: PlanVarietyAssignment[];
  policy?: CreativeVarietyPolicy;
}) {
  const conflictIndices = new Set(
    findCreativeMixConflicts(input.plan, input.policy).flatMap(
      (conflict) => conflict.indices,
    ),
  );
  return input.plan.map((assignment, index) =>
    conflictIndices.has(index)
      ? (input.replacements[index] ?? assignment)
      : assignment,
  );
}
