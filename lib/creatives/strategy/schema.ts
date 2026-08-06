import { z } from "zod";

import {
  CONTENT_GOALS,
  CREATIVE_FORMATS,
  EVIDENCE_TYPES,
  PREFERRED_ASSET_TYPES,
} from "./types";

/**
 * Lightweight schema for LLM structured output.
 * Avoid long maxLength / nested min-max bounds that blow Gemini's state budget.
 * Full semantic validation still runs in validateCreativeStrategy after parse.
 */
export const creativeStrategyLlmSchema = z
  .object({
    version: z.literal(1),
    contentGoal: z.enum(CONTENT_GOALS),
    creativeFormat: z.enum(CREATIVE_FORMATS),
    contentPillar: z.string().min(1),
    visualSubject: z.string().min(1),
    visualConcept: z.string().min(1),
    platformReasoning: z.string().min(1),
    formatReasoning: z.string().min(1),
    preferredAssetTypes: z.array(z.enum(PREFERRED_ASSET_TYPES)).max(6),
    requiredEvidence: z
      .array(
        z.object({
          type: z.enum(EVIDENCE_TYPES),
          description: z.string().min(1),
          sourceRequired: z.boolean(),
        }),
      )
      .max(6),
    factualClaims: z.array(z.string().min(1)).max(8),
    aiGeneration: z.object({
      allowed: z.boolean(),
      role: z.enum([
        "none",
        "background",
        "supporting_scene",
        "conceptual_metaphor",
        "decorative_elements",
        "illustration",
      ]),
      restrictions: z.array(z.string().min(1)).max(8),
    }),
    layoutRequirements: z.object({
      assetCountMin: z.number().int(),
      assetCountMax: z.number().int(),
      requiresHeadline: z.boolean(),
      requiresBody: z.boolean(),
      requiresCta: z.boolean(),
      requiresAnnotations: z.boolean(),
      preferredSlideCount: z.number().int().nullable(),
    }),
    fallbackFormats: z.array(z.enum(CREATIVE_FORMATS)).min(1).max(6),
    confidence: z.number(),
  })
  .passthrough();

/** Strict app-side schema (post-model validation / storage). */
export const creativeStrategySchema = creativeStrategyLlmSchema
  .strip()
  .superRefine((strategy, context) => {
    if (
      strategy.layoutRequirements.assetCountMin >
      strategy.layoutRequirements.assetCountMax
    )
      context.addIssue({
        code: "custom",
        path: ["layoutRequirements", "assetCountMax"],
        message: "assetCountMax must be at least assetCountMin.",
      });
    if (strategy.aiGeneration.allowed && strategy.aiGeneration.role === "none")
      context.addIssue({
        code: "custom",
        path: ["aiGeneration", "role"],
        message: "An allowed AI generation needs a non-none role.",
      });
    if (!strategy.aiGeneration.allowed && strategy.aiGeneration.role !== "none")
      context.addIssue({
        code: "custom",
        path: ["aiGeneration", "role"],
        message: "A disabled AI generation must have the none role.",
      });
  });
