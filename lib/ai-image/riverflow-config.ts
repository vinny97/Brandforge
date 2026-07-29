import "server-only";

import { z } from "zod";

import {
  DEFAULT_RIVERFLOW_MODELS,
  riverflowModelSchema,
  type RiverflowModel,
  type RiverflowModelAlias,
} from "./riverflow-models";

const featureFlagSchema = z
  .enum(["true", "false"])
  .default("false")
  .transform((value) => value === "true");

export const riverflowEnvironmentSchema = z
  .object({
    OPENROUTER_API_KEY: z.string().min(20).optional(),
    RIVERFLOW_STANDARD_MODEL: riverflowModelSchema.default(
      DEFAULT_RIVERFLOW_MODELS.STANDARD,
    ),
    RIVERFLOW_PREMIUM_MODEL: riverflowModelSchema.default(
      DEFAULT_RIVERFLOW_MODELS.PREMIUM,
    ),
    RIVERFLOW_FALLBACK_MODEL: riverflowModelSchema.default(
      DEFAULT_RIVERFLOW_MODELS.FALLBACK,
    ),
    RIVERFLOW_BENCHMARK_MODEL: riverflowModelSchema.default(
      DEFAULT_RIVERFLOW_MODELS.BENCHMARK,
    ),
    FEATURE_RIVERFLOW_PROVIDER: featureFlagSchema,
    FEATURE_RIVERFLOW_ADMIN_TESTING: featureFlagSchema,
    FEATURE_RIVERFLOW_V25_OPTIONS: featureFlagSchema,
  })
  .superRefine((value, context) => {
    if (value.FEATURE_RIVERFLOW_PROVIDER && !value.OPENROUTER_API_KEY)
      context.addIssue({
        code: "custom",
        path: ["OPENROUTER_API_KEY"],
        message:
          "OPENROUTER_API_KEY is required when FEATURE_RIVERFLOW_PROVIDER is true.",
      });
    if (
      value.FEATURE_RIVERFLOW_ADMIN_TESTING &&
      !value.FEATURE_RIVERFLOW_PROVIDER
    )
      context.addIssue({
        code: "custom",
        path: ["FEATURE_RIVERFLOW_ADMIN_TESTING"],
        message:
          "FEATURE_RIVERFLOW_ADMIN_TESTING requires FEATURE_RIVERFLOW_PROVIDER.",
      });
    if (
      value.FEATURE_RIVERFLOW_V25_OPTIONS &&
      !value.FEATURE_RIVERFLOW_PROVIDER
    )
      context.addIssue({
        code: "custom",
        path: ["FEATURE_RIVERFLOW_V25_OPTIONS"],
        message:
          "FEATURE_RIVERFLOW_V25_OPTIONS requires FEATURE_RIVERFLOW_PROVIDER.",
      });
  });

export type RiverflowServerConfig = {
  apiKey?: string;
  models: Record<RiverflowModelAlias, RiverflowModel>;
  features: {
    provider: boolean;
    adminTesting: boolean;
    v25Options: boolean;
  };
};

export function getRiverflowServerConfig(
  environment:
    | NodeJS.ProcessEnv
    | Record<string, string | undefined> = process.env,
): RiverflowServerConfig {
  const parsed = riverflowEnvironmentSchema.parse(environment);
  return {
    apiKey: parsed.OPENROUTER_API_KEY,
    models: {
      STANDARD: parsed.RIVERFLOW_STANDARD_MODEL,
      PREMIUM: parsed.RIVERFLOW_PREMIUM_MODEL,
      FALLBACK: parsed.RIVERFLOW_FALLBACK_MODEL,
      BENCHMARK: parsed.RIVERFLOW_BENCHMARK_MODEL,
    },
    features: {
      provider: parsed.FEATURE_RIVERFLOW_PROVIDER,
      adminTesting: parsed.FEATURE_RIVERFLOW_ADMIN_TESTING,
      v25Options: parsed.FEATURE_RIVERFLOW_V25_OPTIONS,
    },
  };
}

export function resolveRiverflowModelAlias(
  alias: RiverflowModelAlias,
  environment?: NodeJS.ProcessEnv | Record<string, string | undefined>,
) {
  return getRiverflowServerConfig(environment).models[alias];
}
