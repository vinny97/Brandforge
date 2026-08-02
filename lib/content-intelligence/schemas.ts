import { z } from "zod";
import {
  businessCharacteristics,
  businessModels,
  classificationSources,
} from "./types";

const evidenceSchema = z
  .object({
    url: z.string().url().max(2_000),
    label: z.string().trim().min(1).max(300),
  })
  .strict();

export const businessClassificationSchema = z
  .object({
    businessModel: z.enum(businessModels),
    businessModelConfidence: z.number().min(0).max(1),
    industry: z.string().trim().min(1).max(120).nullable(),
    industryConfidence: z.number().min(0).max(1).nullable(),
    characteristics: z
      .array(z.enum(businessCharacteristics))
      .max(businessCharacteristics.length)
      .transform((items) => [...new Set(items)]),
    classificationSource: z.enum(classificationSources),
    reasoningSummary: z.string().trim().min(1).max(1_000),
    sourceEvidence: z.array(evidenceSchema).max(12),
  })
  .strict();

export const confirmBusinessClassificationSchema = businessClassificationSchema
  .pick({
    businessModel: true,
    industry: true,
    characteristics: true,
  })
  .strict();

export type ConfirmBusinessClassificationInput = z.infer<
  typeof confirmBusinessClassificationSchema
>;
