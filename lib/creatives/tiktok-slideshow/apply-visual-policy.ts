import {
  applyVisualPreferencePolicy,
  scoreCreativeSource,
  type CreativeSourceCandidate,
  type VisualPreferenceCandidate,
  type VisualPreferenceSourceType,
} from "@/lib/creatives/sources";
import type { SlideshowGenerationSettings } from "@/lib/creatives/settings";
import type { SlideshowSourcePlan } from "./source-plan";

const sourceTypeMap: Partial<
  Record<CreativeSourceCandidate["type"], VisualPreferenceSourceType>
> = {
  brand_asset: "approved_website_asset",
  customer_upload: "customer_upload",
  approved_website_asset: "approved_website_asset",
  uploaded_screenshot: "product_screenshot",
  product_screenshot: "product_screenshot",
  approved_website_capture: "website_capture",
  website_capture: "website_capture",
  asset_variation: "asset_variation",
  structured_visual: "structured_visual",
  licensed_stock: "licensed_stock",
  ai_supporting_visual: "ai_supporting_visual",
  typography: "typography",
};

function strings(value: unknown) {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

export function applySlideshowVisualPolicy(input: {
  candidates: CreativeSourceCandidate[];
  settings: SlideshowGenerationSettings;
  assignment: SlideshowSourcePlan["slideAssignments"][number];
  businessType?: string | null;
}) {
  const originalById = new Map<string, CreativeSourceCandidate>();
  const policyCandidates = input.candidates.flatMap((candidate, index) => {
    const sourceType = sourceTypeMap[candidate.type];
    if (!sourceType) return [];
    const policyId = `${candidate.id ?? candidate.sourceUrl ?? candidate.type}:${index}`;
    originalById.set(policyId, candidate);
    return [
      {
        id: policyId,
        sourceType,
        baseScore: scoreCreativeSource(candidate),
        approvalStatus:
          typeof candidate.metadata?.approvalStatus === "string"
            ? (candidate.metadata
                .approvalStatus as VisualPreferenceCandidate["approvalStatus"])
            : [
                  "structured_visual",
                  "licensed_stock",
                  "ai_supporting_visual",
                  "typography",
                ].includes(sourceType)
              ? undefined
              : "APPROVED",
        excluded: candidate.metadata?.excluded === true,
        evidenceKinds: strings(
          candidate.metadata?.evidenceKinds,
        ) as VisualPreferenceCandidate["evidenceKinds"],
        width:
          typeof candidate.metadata?.width === "number"
            ? candidate.metadata.width
            : undefined,
        height:
          typeof candidate.metadata?.height === "number"
            ? candidate.metadata.height
            : undefined,
        licenceName:
          typeof candidate.metadata?.licenceName === "string"
            ? candidate.metadata.licenceName
            : undefined,
        licenceUrl:
          typeof candidate.metadata?.licenceUrl === "string"
            ? candidate.metadata.licenceUrl
            : undefined,
        semanticRelevance: candidate.relevance,
        duplicateWithoutPurpose: (() => {
          const mix = candidate.metadata?.slideshowMixPenalty as
            | {
                sameAssetUses?: number;
                repeatedScreenshotAllowed?: boolean;
              }
            | undefined;
          return Boolean(mix?.sameAssetUses && !mix.repeatedScreenshotAllowed);
        })(),
      } satisfies VisualPreferenceCandidate,
    ];
  });
  const policy = applyVisualPreferencePolicy({
    candidates: policyCandidates,
    preference: input.settings.effectivePreference,
    evidenceRequirement: input.assignment.evidenceRequirement,
    stockAllowed: input.settings.stockAllowed,
    aiAllowed: input.settings.aiAllowed,
    businessType: input.businessType,
  });
  const eligibleById = new Map(
    policy.eligible.map((candidate) => [candidate.id, candidate]),
  );
  const rejectionById = new Map(
    policy.rejected.map((item) => [item.candidate.id, item.reason]),
  );
  return input.candidates.map((candidate, index) => {
    const policyId = `${candidate.id ?? candidate.sourceUrl ?? candidate.type}:${index}`;
    const eligible = eligibleById.get(policyId);
    const rejection = rejectionById.get(policyId);
    const visualSourceType = sourceTypeMap[candidate.type];
    const assignmentFit =
      visualSourceType &&
      input.assignment.preferredSourceTypes.includes(visualSourceType)
        ? 0.08
        : -0.06;
    return {
      ...candidate,
      relevance: eligible
        ? Math.min(1, eligible.weightedScore + assignmentFit)
        : candidate.relevance,
      policyRejectionReason: rejection
        ? `visual_policy:${rejection}`
        : candidate.policyRejectionReason,
      metadata: {
        ...candidate.metadata,
        visualSourceType,
        visualPreferencePolicy: eligible
          ? {
              preferenceWeight: eligible.preferenceWeight,
              businessTypeWeight: eligible.businessTypeWeight,
              weightedScore: Math.min(
                1,
                Math.max(0, eligible.weightedScore + assignmentFit),
              ),
              evidenceOverride: eligible.evidenceOverride,
              assignmentFit,
            }
          : { rejectionReason: rejection ?? null },
      },
    };
  });
}
