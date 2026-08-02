import "server-only";

import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";

import { getServerEnvironment } from "@/lib/config/env";
import { creativeStrategySchema } from "./schema";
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
  return validateCreativeStrategy(strategy, input.aiVisualPolicy);
}

const strategySystemPrompt = `You are BrandForge's creative strategist. Select the creative format before selecting a template. Do not select typography merely because assets are unavailable. Prefer approved real proof for product, customer, statistic, offer, or result claims. AI is only for a non-factual supporting visual: never request a fake interface, screenshot, customer, employee, review, testimonial, chart, statistic, logo, or business outcome. Consider recent formats and avoid repetition. Supply fallback formats in priority order. Return only the strict schema.`;

export async function generateCreativeStrategy(
  input: CreativeStrategyInput,
): Promise<CreativeStrategy> {
  const environment = getServerEnvironment();
  if (environment.AI_MOCK_MODE === "true")
    return createDeterministicCreativeStrategy(input);
  const client = new OpenAI({ apiKey: environment.OPENAI_API_KEY });
  const response = await client.responses.parse({
    model: environment.OPENAI_TEXT_MODEL,
    input: [
      { role: "system", content: strategySystemPrompt },
      { role: "user", content: JSON.stringify(input) },
    ],
    text: {
      format: zodTextFormat(creativeStrategySchema, "creative_strategy"),
    },
  });
  return validateCreativeStrategy(response.output_parsed, input.aiVisualPolicy);
}
