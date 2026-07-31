import { z } from "zod";

import {
  CONTENT_GOALS,
  CREATIVE_FORMATS,
  EVIDENCE_TYPES,
  PREFERRED_ASSET_TYPES,
} from "./types";

export const creativeStrategySchema = z
  .object({
    version: z.literal(1),
    contentGoal: z.enum(CONTENT_GOALS),
    creativeFormat: z.enum(CREATIVE_FORMATS),
    contentPillar: z.string().min(1).max(120),
    visualSubject: z.string().min(1).max(500),
    visualConcept: z.string().min(1).max(1200),
    platformReasoning: z.string().min(1).max(1200),
    formatReasoning: z.string().min(1).max(1200),
    preferredAssetTypes: z.array(z.enum(PREFERRED_ASSET_TYPES)).max(8),
    requiredEvidence: z
      .array(
        z
          .object({
            type: z.enum(EVIDENCE_TYPES),
            description: z.string().min(1).max(500),
            sourceRequired: z.boolean(),
          })
          .strict(),
      )
      .max(12),
    factualClaims: z.array(z.string().min(1).max(500)).max(20),
    aiGeneration: z
      .object({
        allowed: z.boolean(),
        role: z.enum([
          "none",
          "background",
          "supporting_scene",
          "conceptual_metaphor",
          "decorative_elements",
          "illustration",
        ]),
        restrictions: z.array(z.string().min(1).max(500)).max(20),
      })
      .strict(),
    layoutRequirements: z
      .object({
        assetCountMin: z.number().int().min(0).max(10),
        assetCountMax: z.number().int().min(0).max(10),
        requiresHeadline: z.boolean(),
        requiresBody: z.boolean(),
        requiresCta: z.boolean(),
        requiresAnnotations: z.boolean(),
        preferredSlideCount: z.number().int().min(1).max(10).nullable(),
      })
      .strict(),
    fallbackFormats: z.array(z.enum(CREATIVE_FORMATS)).min(1).max(8),
    confidence: z.number().min(0).max(1),
  })
  .strict()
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
