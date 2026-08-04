import {
  DEFAULT_CONCEPT_SCORE_WEIGHTS,
  type ConceptScoreWeights,
  type ContentConcept,
  type ContentGenerationMode,
  type ModeCreativeBrief,
} from "./types";

export type ScoreContext = {
  mode: ContentGenerationMode;
  brief: ModeCreativeBrief;
  recentTopics?: string[];
  recentHooks?: string[];
  weights?: ConceptScoreWeights;
};

function clamp01(value: number) {
  return Math.max(0, Math.min(1, value));
}

function tokenSet(value: string) {
  return new Set(
    value
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((token) => token.length > 2),
  );
}

function overlapScore(left: string, right: string) {
  const a = tokenSet(left);
  const b = tokenSet(right);
  if (!a.size || !b.size) return 0;
  let hit = 0;
  for (const token of a) if (b.has(token)) hit += 1;
  return hit / Math.max(a.size, b.size);
}

/** Score a lightweight concept without calling any media APIs. */
export function scoreContentConcept(
  concept: Omit<
    ContentConcept,
    | "brandFitScore"
    | "objectiveFitScore"
    | "originalityScore"
    | "assetFitScore"
    | "templateFitScore"
    | "platformFitScore"
    | "campaignFitScore"
    | "noveltyScore"
    | "modeSpecificFitScore"
    | "costEfficiencyScore"
    | "totalScore"
    | "status"
    | "fitReasons"
    | "rejectionReasons"
  >,
  context: ScoreContext,
): Pick<
  ContentConcept,
  | "brandFitScore"
  | "objectiveFitScore"
  | "originalityScore"
  | "assetFitScore"
  | "templateFitScore"
  | "platformFitScore"
  | "campaignFitScore"
  | "noveltyScore"
  | "modeSpecificFitScore"
  | "costEfficiencyScore"
  | "totalScore"
  | "fitReasons"
  | "rejectionReasons"
  | "status"
> {
  const weights = context.weights ?? DEFAULT_CONCEPT_SCORE_WEIGHTS;
  const brief = context.brief;
  const fitReasons: string[] = [];
  const rejectionReasons: string[] = [];

  const brandFit = clamp01(
    0.55 +
      overlapScore(
        `${concept.hook} ${concept.summary}`,
        `${brief.audience} ${brief.productOrService ?? ""} ${brief.keyBenefit ?? brief.primaryBenefit ?? ""}`,
      ) *
        0.45,
  );
  if (brandFit >= 0.65) fitReasons.push("Fits your brand and audience");

  const objectiveFit = clamp01(
    0.5 +
      overlapScore(
        `${concept.angle} ${concept.callToAction}`,
        `${brief.objective} ${brief.topic} ${brief.offer ?? ""}`,
      ) *
        0.5,
  );
  if (objectiveFit >= 0.65) fitReasons.push("Matches the post objective");

  const recentText = [
    ...(context.recentTopics ?? []),
    ...(context.recentHooks ?? []),
  ].join(" ");
  const similarityToRecent = overlapScore(
    `${concept.hook} ${concept.angle} ${concept.title}`,
    recentText,
  );
  const originality = clamp01(1 - similarityToRecent);
  if (originality >= 0.7) fitReasons.push("Different from your recent posts");
  if (originality < 0.35)
    rejectionReasons.push("Too similar to recent content");

  const assigned = concept.assignedAssetIds?.length ?? 0;
  const missingEssential = concept.assetAssignments?.some(
    (item) => item.required && item.assignmentStatus === "MISSING",
  );
  const assetFit = missingEssential
    ? concept.mediaStrategy === "TYPOGRAPHY_ONLY" ||
      concept.mediaStrategy === "AI_GENERATED"
      ? 0.45
      : 0.15
    : assigned > 0
      ? 0.9
      : concept.mediaStrategy === "CUSTOMER_ASSET" ||
          concept.mediaStrategy === "WEBSITE_ASSET"
        ? 0.55
        : concept.mediaStrategy === "TEMPLATE" ||
            concept.mediaStrategy === "TYPOGRAPHY_ONLY"
          ? 0.75
          : 0.4;
  if (assetFit >= 0.75) fitReasons.push("Uses your assets safely");
  if (missingEssential && assetFit < 0.4)
    rejectionReasons.push("Required assets unavailable");

  const bestTemplate = concept.templateCompatibility?.[0];
  const templateFit = bestTemplate
    ? bestTemplate.score
    : concept.templateFamily
      ? 0.7
      : 0.5;
  if (templateFit >= 0.7) fitReasons.push("Fits a BrandForge template");
  if (bestTemplate && bestTemplate.rejectionReasons.length)
    rejectionReasons.push(...bestTemplate.rejectionReasons.slice(0, 2));

  const platformFit =
    concept.platform.toLowerCase() === brief.platform.toLowerCase() ? 0.9 : 0.6;
  const campaignFit = brief.campaignContext
    ? clamp01(
        0.5 +
          overlapScore(
            concept.angle,
            `${brief.campaignContext.stage} ${brief.campaignContext.campaignGoal}`,
          ) *
            0.5,
      )
    : 0.7;

  const novelty =
    concept.conceptType === "CREATIVE"
      ? 0.85
      : concept.mediaStrategy === "TEMPLATE"
        ? 0.55
        : 0.7;

  let modeSpecificFit = 0.7;
  if (context.mode === "MANUAL" && brief.prompt) {
    modeSpecificFit = clamp01(
      0.45 +
        overlapScore(
          `${concept.hook} ${concept.summary} ${concept.angle}`,
          brief.prompt,
        ) *
          0.55,
    );
    if (modeSpecificFit >= 0.65) fitReasons.push("Follows your prompt");
  } else if (context.mode === "AUTOPILOT") {
    modeSpecificFit = clamp01(0.55 + originality * 0.25 + objectiveFit * 0.2);
    if (modeSpecificFit >= 0.65) fitReasons.push("Fits this week’s plan");
  } else if (context.mode === "CAMPAIGN") {
    modeSpecificFit = campaignFit;
    if (modeSpecificFit >= 0.65) fitReasons.push("Best fit for this campaign stage");
  }

  const costEfficiency =
    concept.estimatedCostClass === "LOW"
      ? 1
      : concept.estimatedCostClass === "MEDIUM"
        ? 0.65
        : 0.35;
  if (costEfficiency >= 0.9 && assigned > 0)
    fitReasons.push("Requires no additional AI media");

  const totalScore = clamp01(
    brandFit * weights.brandFit +
      objectiveFit * weights.objectiveFit +
      originality * weights.originality +
      assetFit * weights.assetFit +
      templateFit * weights.templateFit +
      platformFit * weights.platformFit +
      novelty * weights.novelty +
      modeSpecificFit * weights.modeSpecificFit +
      costEfficiency * weights.costEfficiency,
  );

  const rejected = rejectionReasons.length > 0 || totalScore < 0.35;
  return {
    brandFitScore: brandFit,
    objectiveFitScore: objectiveFit,
    originalityScore: originality,
    assetFitScore: assetFit,
    templateFitScore: templateFit,
    platformFitScore: platformFit,
    campaignFitScore: campaignFit,
    noveltyScore: novelty,
    modeSpecificFitScore: modeSpecificFit,
    costEfficiencyScore: costEfficiency,
    totalScore,
    fitReasons: fitReasons.slice(0, 4),
    rejectionReasons,
    status: rejected ? "REJECTED" : "SCORED",
  };
}

export function selectWinningConcept(concepts: ContentConcept[]): {
  selected: ContentConcept;
  rejected: ContentConcept[];
  selectionReason: string;
  rankedConceptIds: string[];
  selectionReasons: string[];
  rejectedReasonsByConcept: Record<string, string[]>;
} {
  const ranked = [...concepts]
    .filter((concept) => concept.status !== "REJECTED")
    .sort((left, right) => right.totalScore - left.totalScore);
  const selected = ranked[0] ?? concepts[0];
  if (!selected) throw new Error("No content concepts were available.");
  const rejected = concepts
    .filter((concept) => concept.id !== selected.id)
    .map((concept) => ({ ...concept, status: "REJECTED" as const }));
  const selectionReasons = selected.fitReasons.length
    ? selected.fitReasons
    : ["Highest overall fit for brand, objective and available assets."];
  const rejectedReasonsByConcept = Object.fromEntries(
    rejected.map((concept) => [
      concept.id,
      concept.rejectionReasons?.length
        ? concept.rejectionReasons
        : ["A stronger concept was selected for this request."],
    ]),
  );
  return {
    selected: { ...selected, status: "SELECTED" },
    rejected,
    selectionReason: selectionReasons[0]!,
    rankedConceptIds: ranked.map((concept) => concept.id),
    selectionReasons,
    rejectedReasonsByConcept,
  };
}
