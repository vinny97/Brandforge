import "server-only";

import { completeStructuredJson } from "@/lib/ai/structured-completion";
import { getServerEnvironment } from "@/lib/config/env";
import { creativeStrategyLlmSchema } from "./schema";
import { canUseAiSupportingVisual } from "./evidence-policy";
import { defaultFormatForGoal, formatFallbacks } from "./format-policy";
import { validateCreativeStrategy } from "./validate-strategy";
import type {
  ContentGoal,
  CreativeStrategy,
  CreativeStrategyInput,
} from "./types";

function contentGoalForObjective(objective: string): ContentGoal {
  const value = objective.toLowerCase();
  if (/(demo|demonstrate|feature|how it works)/.test(value))
    return "demonstrate";
  if (/(testimonial|review|trust|case study|result)/.test(value))
    return "build_trust";
  if (/(sale|offer|discount|book|buy|convert)/.test(value)) return "convert";
  if (/(tip|learn|educate|guide|how to)/.test(value)) return "educate";
  if (/(launch|announce|new|event)/.test(value)) return "announce";
  if (/(comment|question|engage|conversation)/.test(value)) return "engage";
  return "entertain";
}

function hasAssetType(input: CreativeStrategyInput, pattern: RegExp) {
  return input.availableAssets.strongCandidates.some((asset) =>
    pattern.test(
      `${asset.type} ${asset.description} ${asset.relevanceTags.join(" ")}`,
    ),
  );
}

export function createDeterministicCreativeStrategy(
  input: CreativeStrategyInput,
): CreativeStrategy {
  const contentGoal = contentGoalForObjective(input.objective);
  const strategyPack = input.strategyPack;
  const hasScreenshot = hasAssetType(
    input,
    /screenshot|interface|dashboard|app/i,
  );
  const hasAsset = input.availableAssets.totalApprovedAssets > 0;
  let creativeFormat = defaultFormatForGoal(
    contentGoal,
    hasScreenshot,
    hasAsset,
  );
  const businessModel = input.businessClassification?.businessModel;
  if (
    businessModel === "saas" &&
    hasScreenshot &&
    ["demonstrate", "educate"].includes(contentGoal)
  )
    creativeFormat = "product_screenshot";
  if (
    businessModel === "ecommerce" &&
    hasAsset &&
    ["announce", "convert"].includes(contentGoal)
  )
    creativeFormat = "asset_led";
  const preferredPackFormat = strategyPack?.formatPriorities.find((format) =>
    format === "product_screenshot"
      ? hasScreenshot
      : !["asset_led", "website_capture", "screenshot_walkthrough"].includes(
          format,
        ) || hasAsset,
  );
  if (
    preferredPackFormat &&
    (creativeFormat === "ai_supporting_visual" ||
      (businessModel === "saas" && hasScreenshot))
  )
    creativeFormat = preferredPackFormat;
  const learnedFormat =
    input.evidenceSummary?.outcomeLearning?.preferredFormats.find((format) =>
      format === "product_screenshot"
        ? hasScreenshot
        : !["asset_led", "website_capture", "screenshot_walkthrough"].includes(
            format,
          ) || hasAsset,
    );
  if (learnedFormat && creativeFormat === "ai_supporting_visual")
    creativeFormat = learnedFormat;
  if (
    creativeFormat === "ai_supporting_visual" &&
    (!input.aiVisualPolicy.supportingVisualsEnabled ||
      input.aiVisualPolicy.mode === "disabled")
  )
    creativeFormat = "process";
  const factual =
    /\b(price|discount|offer|sale|launch|event|location|result|testimonial|review|%|\d+)\b/i.test(
      `${input.objective} ${input.offer ?? ""}`,
    );
  const requiredEvidence = factual
    ? [
        {
          type: /price|discount|offer|sale/i.test(
            `${input.objective} ${input.offer ?? ""}`,
          )
            ? ("offer" as const)
            : ("business_result" as const),
          description:
            "Verify this factual claim with an approved brand or customer source.",
          sourceRequired: true,
        },
      ]
    : [];
  const aiAllowed =
    creativeFormat === "ai_supporting_visual" &&
    !factual &&
    input.aiVisualPolicy.supportingVisualsEnabled;
  const strategy: CreativeStrategy = {
    version: 1,
    contentGoal,
    creativeFormat,
    contentPillar:
      input.evidenceSummary?.outcomeLearning?.preferredPillars[0] ??
      strategyPack?.contentPillars[0] ??
      input.objective,
    visualSubject: input.offer || input.brand.name,
    visualConcept:
      creativeFormat === "ai_supporting_visual"
        ? `A conceptual, non-factual scene that supports ${input.objective}.`
        : `A clear ${creativeFormat.replaceAll("_", " ")} treatment for ${input.objective}.`,
    platformReasoning:
      "Use a clear, vertically legible Instagram treatment with a focused single message.",
    formatReasoning:
      creativeFormat === "typography"
        ? "Typography is selected for a concise announcement or conversion message, not because an image is missing."
        : `This format best supports the ${contentGoal} goal with the available evidence.${input.evidenceSummary?.pageAwareAssetCount ? ` ${input.evidenceSummary.pageAwareAssetCount} approved page-aware assets are available.` : ""}${businessModel ? ` The brand's ${businessModel.replaceAll("_", " ")} model also informed this choice.` : ""}${strategyPack ? ` Strategy pack: ${strategyPack.id}.` : ""}${input.evidenceSummary?.outcomeLearning?.guidance.length ? " Repeated customer-reported post outcomes also informed this recommendation." : ""}`,
    preferredAssetTypes: hasScreenshot
      ? ["app_screenshot"]
      : hasAsset
        ? ["product_photo", "customer_asset"]
        : [],
    requiredEvidence,
    factualClaims: factual ? [input.offer || input.objective] : [],
    aiGeneration: aiAllowed
      ? {
          allowed: true,
          role: "conceptual_metaphor",
          restrictions: [
            "Do not generate logos, interface screens, dashboards, testimonials, reviews, metrics, charts, customers, employees, or business results.",
            "The image is a non-factual supporting visual and cannot be used as evidence.",
          ],
        }
      : {
          allowed: false,
          role: "none",
          restrictions: ["Use approved real evidence for factual claims."],
        },
    layoutRequirements: {
      assetCountMin:
        creativeFormat === "typography" || creativeFormat === "text_only"
          ? 0
          : 1,
      assetCountMax: creativeFormat === "carousel_story" ? 10 : 2,
      requiresHeadline: creativeFormat !== "text_only",
      requiresBody: ["checklist", "process", "carousel_story"].includes(
        creativeFormat,
      ),
      requiresCta: contentGoal === "convert" || contentGoal === "announce",
      requiresAnnotations: [
        "screenshot_walkthrough",
        "comparison",
        "process",
      ].includes(creativeFormat),
      preferredSlideCount: creativeFormat === "carousel_story" ? 5 : null,
    },
    fallbackFormats: formatFallbacks[creativeFormat],
    confidence: 0.55,
  };
  // An AI supporting visual is only valid for evidence-free, unrestricted
  // subjects. When the objective/offer is evidence-bound or contains a
  // restricted subject (customers, results, reviews, UI…), downgrade to an
  // evidence-neutral layout instead of failing validation and killing the
  // whole generation job. resolveProductionStrategy adjusts further later.
  if (
    strategy.creativeFormat === "ai_supporting_visual" &&
    !canUseAiSupportingVisual(strategy)
  ) {
    const downgraded: CreativeStrategy = {
      ...strategy,
      creativeFormat: "process",
      visualConcept: `A clear process treatment for ${input.objective}.`,
      formatReasoning: `${strategy.formatReasoning} Downgraded from ai_supporting_visual because the subject is evidence-bound or restricted.`,
      aiGeneration: {
        allowed: false,
        role: "none",
        restrictions: ["Use approved real evidence for factual claims."],
      },
      layoutRequirements: {
        ...strategy.layoutRequirements,
        assetCountMin: 0,
        requiresAnnotations: false,
      },
      fallbackFormats: formatFallbacks.process,
    };
    return validateCreativeStrategy(downgraded, input.aiVisualPolicy);
  }
  return validateCreativeStrategy(strategy, input.aiVisualPolicy);
}

const strategySystemPrompt = `You are BrandForge's creative strategist. Select the creative format before selecting a template. Do not select typography merely because assets are unavailable. Prefer approved real proof for product, customer, statistic, offer, or result claims. AI is only for a non-factual supporting visual: never request a fake interface, screenshot, customer, employee, review, testimonial, chart, statistic, logo, or business outcome. Consider recent formats and avoid repetition. Supply fallback formats in priority order. Return only the strict schema.`;

/**
 * AI strategy when providers are healthy; deterministic fallback when OpenAI is
 * out of credits, Gemini rejects a heavy schema, or any structured call fails.
 * Jobs must never die solely because the strategist model is unavailable.
 */
export async function generateCreativeStrategy(
  input: CreativeStrategyInput,
): Promise<CreativeStrategy> {
  const environment = getServerEnvironment();
  if (environment.AI_MOCK_MODE === "true")
    return createDeterministicCreativeStrategy(input);
  try {
    const completed = await completeStructuredJson({
      // Use the lighter schema for the model wire; full validation runs after.
      schema: creativeStrategyLlmSchema,
      schemaName: "creative_strategy",
      system: strategySystemPrompt,
      user: compactStrategyUserPayload(input),
    });
    return validateCreativeStrategy(completed.data, input.aiVisualPolicy);
  } catch (error) {
    console.warn("Creative strategy AI failed; using deterministic strategy", {
      message: error instanceof Error ? error.message.slice(0, 240) : String(error),
      objective: input.objective?.slice(0, 80),
    });
    return createDeterministicCreativeStrategy(input);
  }
}

/** Drop heavy nested asset payloads before the model call (cost + schema size). */
function compactStrategyUserPayload(input: CreativeStrategyInput) {
  return {
    objective: input.objective,
    offer: input.offer,
    brand: {
      name: input.brand.name,
      industry: input.brand.industry,
      description: input.brand.description,
    },
    businessClassification: input.businessClassification,
    availableAssets: {
      totalApprovedAssets: input.availableAssets.totalApprovedAssets,
      byType: input.availableAssets.byType,
      strongCandidates: input.availableAssets.strongCandidates
        .slice(0, 6)
        .map((asset) => ({
          type: asset.type,
          description: asset.description?.slice(0, 120),
          qualityScore: asset.qualityScore,
        })),
    },
    aiVisualPolicy: input.aiVisualPolicy,
    strategyPack: input.strategyPack
      ? {
          id: input.strategyPack.id,
          contentPillars: input.strategyPack.contentPillars?.slice(0, 4),
          formatPriorities: input.strategyPack.formatPriorities?.slice(0, 6),
        }
      : null,
    evidenceSummary: input.evidenceSummary
      ? {
          pageAwareAssetCount: input.evidenceSummary.pageAwareAssetCount,
          preferredFormats:
            input.evidenceSummary.outcomeLearning?.preferredFormats?.slice(
              0,
              4,
            ),
          preferredPillars:
            input.evidenceSummary.outcomeLearning?.preferredPillars?.slice(
              0,
              4,
            ),
        }
      : null,
  };
}
