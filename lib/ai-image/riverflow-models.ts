import { z } from "zod";

import { AiImageValidationError } from "./errors";

export const RIVERFLOW_MODELS = [
  "sourceful/riverflow-v2-fast",
  "sourceful/riverflow-v2-pro",
  "sourceful/riverflow-v2.5-fast",
  "sourceful/riverflow-v2.5-pro",
] as const;

export const riverflowModelSchema = z.enum(RIVERFLOW_MODELS);

export type RiverflowModel = z.infer<typeof riverflowModelSchema>;

export const RIVERFLOW_MODEL_ALIASES = [
  "STANDARD",
  "PREMIUM",
  "FALLBACK",
  "BENCHMARK",
] as const;

export type RiverflowModelAlias = (typeof RIVERFLOW_MODEL_ALIASES)[number];

export const DEFAULT_RIVERFLOW_MODELS: Record<
  RiverflowModelAlias,
  RiverflowModel
> = {
  STANDARD: "sourceful/riverflow-v2.5-fast",
  PREMIUM: "sourceful/riverflow-v2.5-pro",
  FALLBACK: "sourceful/riverflow-v2-fast",
  BENCHMARK: "sourceful/riverflow-v2-pro",
};

export function isRiverflowModel(value: string): value is RiverflowModel {
  return riverflowModelSchema.safeParse(value).success;
}

export function requireRiverflowModel(value: string): RiverflowModel {
  const parsed = riverflowModelSchema.safeParse(value);
  if (!parsed.success)
    throw new AiImageValidationError(
      "AI_IMAGE_MODEL_NOT_ALLOWED",
      "The requested image model is not allowlisted.",
    );
  return parsed.data;
}
