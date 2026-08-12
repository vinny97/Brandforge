import type { CreativeContext, TemplateBusinessType } from "./contract";
import type { CreativePresentationStrategy } from "./presentation-strategy";
import type { UnifiedTemplate } from "./unified-registry";

export type TemplateResolutionRequest = {
  businessType: TemplateBusinessType;
  platform: string;
  contentPurpose: string;
  marketingGoal: string;
  creativeContext: CreativeContext;
  presentationStrategy: CreativePresentationStrategy;
  resolvedAssets: Record<
    string,
    { semanticType?: string; resolverScore?: number } | null
  >;
  textRequirements?: Record<string, number>;
  recentHistory?: {
    templateIds?: string[];
    templateFamilies?: string[];
    providers?: Array<UnifiedTemplate["provider"]>;
  };
};
export type RankedTemplateCandidate = {
  template: UnifiedTemplate;
  score: number;
  scoreBreakdown: Record<string, number>;
  rejectionReason?: string;
};

function includesScore(values: string[], requested: string, weight: number) {
  return values.includes(requested) ? weight : 0;
}
function availableSlots(input: TemplateResolutionRequest) {
  return new Set(
    Object.entries(input.resolvedAssets)
      .filter(([, asset]) => Boolean(asset))
      .map(([slot]) => slot),
  );
}

export function resolveTemplate(
  templates: UnifiedTemplate[],
  request: TemplateResolutionRequest,
) {
  const available = availableSlots(request);
  const ranked = templates
    .map((template): RankedTemplateCandidate => {
      if (!["APPROVED", "ONBOARDING_APPROVED"].includes(template.status))
        return {
          template,
          score: 0,
          scoreBreakdown: {},
          rejectionReason: "TEMPLATE_NOT_APPROVED",
        };
      if (!template.supportedPlatforms.includes(request.platform))
        return {
          template,
          score: 0,
          scoreBreakdown: {},
          rejectionReason: "PLATFORM_UNSUPPORTED",
        };
      if (
        template.creativeContext === "PAID_AD" &&
        request.creativeContext === "ORGANIC_SOCIAL"
      )
        return {
          template,
          score: 0,
          scoreBreakdown: {},
          rejectionReason: "PAID_AD_NOT_ORGANIC",
        };
      const missing = template.requiredSlots.filter(
        (slot) =>
          !available.has(slot) &&
          !["headline", "supportingText", "cta"].includes(slot),
      );
      if (missing.length)
        return {
          template,
          score: 0,
          scoreBreakdown: {},
          rejectionReason: `MISSING_REQUIRED_SLOT:${missing.join(",")}`,
        };
      const text = request.textRequirements ?? {};
      const capacity = template.textCapacity ?? {};
      if (
        Object.entries(text).some(
          ([key, length]) =>
            typeof capacity[key] === "number" && length > Number(capacity[key]),
        )
      )
        return {
          template,
          score: 0,
          scoreBreakdown: {},
          rejectionReason: "TEXT_CAPACITY_EXCEEDED",
        };
      const supportsStrategy =
        request.presentationStrategy === "BEFORE_AFTER"
          ? /BEFORE_AFTER|COMPARISON/.test(template.templateFamily)
          : request.presentationStrategy === "PROMOTIONAL_TEMPLATE"
            ? template.creativeContext === "PROMOTIONAL_SOCIAL"
            : true;
      if (!supportsStrategy)
        return {
          template,
          score: 0,
          scoreBreakdown: {},
          rejectionReason: "PRESENTATION_STRATEGY_INCOMPATIBLE",
        };
      const history = request.recentHistory ?? {};
      const breakdown = {
        businessType: includesScore(
          template.businessTypes,
          request.businessType,
          0.14,
        ),
        contentPurpose: includesScore(
          template.contentPurposes,
          request.contentPurpose,
          0.14,
        ),
        marketingGoal: includesScore(
          template.marketingGoals,
          request.marketingGoal,
          0.1,
        ),
        creativeContext:
          template.creativeContext === request.creativeContext ? 0.12 : 0,
        presentationStrategy: 0.1,
        assets: Math.min(
          0.12,
          [...available].reduce(
            (total, slot) =>
              total + (request.resolvedAssets[slot]?.resolverScore ?? 0) * 0.03,
            0,
          ),
        ),
        quality: (template.qualityScore ?? 0.5) * 0.1,
        organic:
          request.creativeContext === "ORGANIC_SOCIAL"
            ? (template.organicSuitabilityScore ?? 0.5) * 0.1
            : (template.promotionalSuitabilityScore ?? 0.5) * 0.1,
        recentTemplatePenalty: history.templateIds?.includes(template.id)
          ? -0.12
          : 0,
        recentFamilyPenalty: history.templateFamilies?.includes(
          template.templateFamily,
        )
          ? -0.06
          : 0,
        recentProviderPenalty: history.providers?.includes(template.provider)
          ? -0.04
          : 0,
      };
      return {
        template,
        score: Math.max(
          0,
          Object.values(breakdown).reduce((sum, value) => sum + value, 0),
        ),
        scoreBreakdown: breakdown,
      };
    })
    .sort(
      (a, b) => b.score - a.score || a.template.id.localeCompare(b.template.id),
    );
  return {
    selected: ranked.find((candidate) => !candidate.rejectionReason) ?? null,
    ranked,
  };
}

/** Execution is provider-agnostic: rendering failures simply advance rank. */
export async function renderRankedTemplates<T>(input: {
  candidates: RankedTemplateCandidate[];
  render: (template: UnifiedTemplate) => Promise<T>;
}) {
  const failures: Array<{ template: UnifiedTemplate; reason: string }> = [];
  for (const candidate of input.candidates.filter(
    (item) => !item.rejectionReason,
  )) {
    try {
      return {
        result: await input.render(candidate.template),
        candidate,
        failures,
      };
    } catch (error) {
      failures.push({
        template: candidate.template,
        reason: error instanceof Error ? error.message : "RENDER_FAILED",
      });
    }
  }
  return { result: null, candidate: null, failures };
}
