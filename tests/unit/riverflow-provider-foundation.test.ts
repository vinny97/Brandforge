import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import {
  capabilityAccepts,
  validateRiverflowImageRequest,
} from "@/lib/ai-image/capability-validator";
import type {
  AiImageActualCost,
  AiImageCostEstimate,
  AiImageGenerationRequest,
} from "@/lib/ai-image/contracts";
import { AiImageValidationError } from "@/lib/ai-image/errors";
import {
  normalizeOpenRouterEndpointCapabilities,
  type OpenRouterImageEndpointCapabilities,
} from "@/lib/ai-image/openrouter-capabilities";
import {
  getRiverflowServerConfig,
  resolveRiverflowModelAlias,
} from "@/lib/ai-image/riverflow-config";
import {
  RIVERFLOW_MODELS,
  isRiverflowModel,
  requireRiverflowModel,
} from "@/lib/ai-image/riverflow-models";

const model = "sourceful/riverflow-v2.5-fast";

function endpoint(
  overrides: Partial<OpenRouterImageEndpointCapabilities> = {},
): OpenRouterImageEndpointCapabilities {
  const { supported_parameters, ...endpointOverrides } = overrides;
  return {
    provider_slug: "sourceful",
    supported_parameters: {
      resolution: { type: "enum", values: ["1K", "2K"] },
      size: { type: "enum", values: ["1K", "2K", "1024x1024"] },
      aspect_ratio: { type: "enum", values: ["1:1", "4:5"] },
      output_format: { type: "enum", values: ["png", "jpeg"] },
      n: { type: "range", min: 1, max: 1 },
      input_references: { type: "range", min: 0, max: 2 },
      background: { type: "enum", values: ["auto", "opaque"] },
      quality: { type: "enum", values: ["auto", "high"] },
      ...supported_parameters,
    },
    allowed_passthrough_parameters: ["reasoning", "scoring_prompt"],
    supports_streaming: false,
    ...endpointOverrides,
  };
}

function request(
  overrides: Partial<AiImageGenerationRequest> = {},
): AiImageGenerationRequest {
  return {
    model,
    prompt: "Create a restrained editorial product background.",
    candidateCount: 1,
    resolution: "1K",
    aspectRatio: "1:1",
    outputFormat: "png",
    idempotencyKey: "riverflow-f1-test",
    ...overrides,
  };
}

function expectValidationCode(
  operation: () => unknown,
  code: AiImageValidationError["code"],
) {
  try {
    operation();
    throw new Error("Expected validation to fail.");
  } catch (error) {
    expect(error).toBeInstanceOf(AiImageValidationError);
    expect((error as AiImageValidationError).code).toBe(code);
  }
}

describe("Riverflow server configuration", () => {
  it("defaults every feature flag to false without requiring an API key", () => {
    const config = getRiverflowServerConfig({});
    expect(config.features).toEqual({
      provider: false,
      adminTesting: false,
      v25Options: false,
    });
    expect(config.apiKey).toBeUndefined();
  });

  it("parses valid true and false feature flags", () => {
    const config = getRiverflowServerConfig({
      OPENROUTER_API_KEY: "sk-or-valid-riverflow-test-key",
      FEATURE_RIVERFLOW_PROVIDER: "true",
      FEATURE_RIVERFLOW_ADMIN_TESTING: "true",
      FEATURE_RIVERFLOW_V25_OPTIONS: "false",
    });
    expect(config.features).toEqual({
      provider: true,
      adminTesting: true,
      v25Options: false,
    });
  });

  it("rejects malformed feature flags", () => {
    expect(() =>
      getRiverflowServerConfig({ FEATURE_RIVERFLOW_PROVIDER: "yes" }),
    ).toThrow();
  });

  it("rejects a missing key only when the provider is enabled", () => {
    expect(() =>
      getRiverflowServerConfig({ FEATURE_RIVERFLOW_PROVIDER: "true" }),
    ).toThrow(/OPENROUTER_API_KEY/);
    expect(() =>
      getRiverflowServerConfig({ FEATURE_RIVERFLOW_PROVIDER: "false" }),
    ).not.toThrow();
  });

  it("enforces feature dependencies", () => {
    expect(() =>
      getRiverflowServerConfig({
        FEATURE_RIVERFLOW_ADMIN_TESTING: "true",
      }),
    ).toThrow(/requires FEATURE_RIVERFLOW_PROVIDER/);
    expect(() =>
      getRiverflowServerConfig({ FEATURE_RIVERFLOW_V25_OPTIONS: "true" }),
    ).toThrow(/requires FEATURE_RIVERFLOW_PROVIDER/);
  });

  it("resolves every alias to a strongly typed allowlisted model", () => {
    expect(resolveRiverflowModelAlias("STANDARD", {})).toBe(
      "sourceful/riverflow-v2.5-fast",
    );
    expect(resolveRiverflowModelAlias("PREMIUM", {})).toBe(
      "sourceful/riverflow-v2.5-pro",
    );
    expect(resolveRiverflowModelAlias("FALLBACK", {})).toBe(
      "sourceful/riverflow-v2-fast",
    );
    expect(resolveRiverflowModelAlias("BENCHMARK", {})).toBe(
      "sourceful/riverflow-v2-pro",
    );
  });

  it("rejects an invalid model configured for an alias", () => {
    expect(() =>
      getRiverflowServerConfig({
        RIVERFLOW_STANDARD_MODEL: "sourceful/riverflow-future",
      }),
    ).toThrow();
  });
});

describe("Riverflow model allowlist", () => {
  it("accepts exactly the four approved models", () => {
    expect(RIVERFLOW_MODELS).toHaveLength(4);
    for (const allowed of RIVERFLOW_MODELS) {
      expect(isRiverflowModel(allowed)).toBe(true);
      expect(requireRiverflowModel(allowed)).toBe(allowed);
    }
  });

  it.each([
    "sourceful/riverflow-v3-fast",
    "openai/gpt-image-2",
    "client/custom-model",
  ])("rejects non-allowlisted model %s", (value) => {
    expect(isRiverflowModel(value)).toBe(false);
    expectValidationCode(
      () => requireRiverflowModel(value),
      "AI_IMAGE_MODEL_NOT_ALLOWED",
    );
  });
});

describe("OpenRouter capability normalization and validation", () => {
  it("supports enum, range and boolean descriptors", () => {
    expect(capabilityAccepts({ type: "enum", values: ["1K"] }, "1K")).toBe(
      true,
    );
    expect(capabilityAccepts({ type: "range", min: 1, max: 2 }, 2)).toBe(
      true,
    );
    expect(capabilityAccepts({ type: "boolean" }, true)).toBe(true);
    expect(capabilityAccepts(undefined, "1K")).toBe(false);
  });

  it("rejects missing runtime capabilities", () => {
    expectValidationCode(
      () => normalizeOpenRouterEndpointCapabilities(model, null),
      "AI_IMAGE_CAPABILITIES_UNAVAILABLE",
    );
  });

  it("accepts valid 1K text-to-image configuration", () => {
    const capabilities = normalizeOpenRouterEndpointCapabilities(
      model,
      endpoint(),
    );
    expect(validateRiverflowImageRequest(request(), capabilities)).toMatchObject(
      {
        model,
        resolution: "1K",
        candidateCount: 1,
      },
    );
  });

  it("treats an absent requested parameter as unsupported", () => {
    const capabilities = normalizeOpenRouterEndpointCapabilities(
      model,
      {
        provider_slug: "sourceful",
        supported_parameters: {
          n: { type: "range", min: 1, max: 1 },
        },
      },
    );
    expectValidationCode(
      () =>
        validateRiverflowImageRequest(
          request({ resolution: "1K", aspectRatio: undefined }),
          capabilities,
        ),
      "AI_IMAGE_RESOLUTION_NOT_SUPPORTED",
    );
  });

  it("rejects unsupported 4K resolution for a Fast endpoint", () => {
    const capabilities = normalizeOpenRouterEndpointCapabilities(
      model,
      endpoint(),
    );
    expectValidationCode(
      () =>
        validateRiverflowImageRequest(
          request({ resolution: "4K" }),
          capabilities,
        ),
      "AI_IMAGE_RESOLUTION_NOT_SUPPORTED",
    );
  });

  it("validates endpoint-level candidate count without assuming n=2", () => {
    const singleOutput = normalizeOpenRouterEndpointCapabilities(
      model,
      endpoint(),
    );
    expect(() =>
      validateRiverflowImageRequest(request({ candidateCount: 1 }), singleOutput),
    ).not.toThrow();
    expectValidationCode(
      () =>
        validateRiverflowImageRequest(
          request({ candidateCount: 2 }),
          singleOutput,
        ),
      "AI_IMAGE_CANDIDATE_COUNT_NOT_SUPPORTED",
    );

    const twoOutputs = normalizeOpenRouterEndpointCapabilities(
      model,
      endpoint({
        supported_parameters: {
          n: { type: "range", min: 1, max: 2 },
        },
      }),
    );
    expect(() =>
      validateRiverflowImageRequest(request({ candidateCount: 2 }), twoOutputs),
    ).not.toThrow();
  });

  it("enforces the runtime reference limit", () => {
    const capabilities = normalizeOpenRouterEndpointCapabilities(
      model,
      endpoint(),
    );
    const referenceAssets = [0, 1, 2].map((order) => ({
      assetId: `00000000-0000-4000-8000-00000000000${order}`,
      role: "BRAND_REFERENCE" as const,
      order,
    }));
    expectValidationCode(
      () =>
        validateRiverflowImageRequest(
          request({ referenceAssets }),
          capabilities,
        ),
      "AI_IMAGE_REFERENCE_LIMIT_EXCEEDED",
    );
  });

  it("rejects conflicting explicit size and resolution", () => {
    const capabilities = normalizeOpenRouterEndpointCapabilities(
      model,
      endpoint(),
    );
    expectValidationCode(
      () =>
        validateRiverflowImageRequest(
          request({ size: "1024x1024", resolution: "1K" }),
          capabilities,
        ),
      "AI_IMAGE_SIZE_CONFLICT",
    );
  });

  it("validates output, background and aspect ratio options", () => {
    const capabilities = normalizeOpenRouterEndpointCapabilities(
      model,
      endpoint(),
    );
    expectValidationCode(
      () =>
        validateRiverflowImageRequest(
          request({ outputFormat: "webp" }),
          capabilities,
        ),
      "AI_IMAGE_OUTPUT_FORMAT_NOT_SUPPORTED",
    );
    expectValidationCode(
      () =>
        validateRiverflowImageRequest(
          request({ background: "transparent" }),
          capabilities,
        ),
      "AI_IMAGE_BACKGROUND_NOT_SUPPORTED",
    );
    expectValidationCode(
      () =>
        validateRiverflowImageRequest(
          request({ aspectRatio: "16:9" }),
          capabilities,
        ),
      "AI_IMAGE_ASPECT_RATIO_NOT_SUPPORTED",
    );
  });

  it("accepts only explicitly allowlisted provider passthrough options", () => {
    const capabilities = normalizeOpenRouterEndpointCapabilities(
      model,
      endpoint(),
    );
    expect(() =>
      validateRiverflowImageRequest(
        request({
          providerOptions: {
            sourceful: { scoring_prompt: "Prefer faithful composition." },
          },
        }),
        capabilities,
      ),
    ).not.toThrow();
    expectValidationCode(
      () =>
        validateRiverflowImageRequest(
          request({
            providerOptions: {
              sourceful: { undocumented_option: true },
            },
          }),
          capabilities,
        ),
      "AI_IMAGE_PROVIDER_OPTION_NOT_SUPPORTED",
    );
  });
});

describe("provider-neutral contracts", () => {
  it("represents text-to-image without a reference URL", () => {
    const textToImage = request({ referenceAssets: undefined });
    expect(textToImage.referenceAssets).toBeUndefined();
    expect(textToImage).not.toHaveProperty("signedUrl");
  });

  it("represents approved reference asset IDs and roles without signed URLs", () => {
    const reference = {
      assetId: "00000000-0000-4000-8000-000000000001",
      role: "AUTHENTIC_PRODUCT" as const,
      order: 0,
    };
    const imageToImage = request({ referenceAssets: [reference] });
    expect(imageToImage.referenceAssets).toEqual([reference]);
    expect(reference).not.toHaveProperty("url");
    expect(reference).not.toHaveProperty("signedUrl");
  });

  it("distinguishes a display estimate from finalized actual cost", () => {
    const estimate: AiImageCostEstimate = {
      kind: "ESTIMATE",
      amount: null,
      currency: "USD",
      pricingSource: "UNAVAILABLE",
      pricingLines: [],
      isFinal: false,
      model,
      resolution: "1K",
      outputCount: 1,
    };
    const actual: AiImageActualCost = {
      kind: "ACTUAL",
      amount: 0.04,
      currency: "USD",
      pricingSource: "PROVIDER_USAGE",
      pricingLines: [],
      isFinal: true,
      model,
      resolution: "1K",
      outputCount: 1,
    };
    expect(estimate.isFinal).toBe(false);
    expect(actual.isFinal).toBe(true);
    expect(actual.pricingSource).toBe("PROVIDER_USAGE");
  });

  it("does not modify existing customer provider wiring", () => {
    const registry = readFileSync(
      new URL("../../lib/brandforge/provider-registry.ts", import.meta.url),
      "utf8",
    );
    const productionImages = readFileSync(
      new URL("../../lib/ai/providers.ts", import.meta.url),
      "utf8",
    );
    expect(registry.toLowerCase()).not.toContain("riverflow");
    expect(productionImages.toLowerCase()).not.toContain("riverflow");
  });
});
