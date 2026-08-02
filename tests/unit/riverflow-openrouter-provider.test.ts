import { readFileSync } from "node:fs";
import sharp from "sharp";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { validateRiverflowImageRequest } from "@/lib/ai-image/capability-validator";
import type { AiImageGenerationRequest } from "@/lib/ai-image/contracts";
import {
  AiImageValidationError,
  RiverflowProviderError,
} from "@/lib/ai-image/errors";
import {
  normalizeOpenRouterEndpointCapabilities,
  type OpenRouterImageEndpointCapabilities,
} from "@/lib/ai-image/openrouter-capabilities";
import { OpenRouterCapabilityService } from "@/lib/ai-image/providers/openrouter-capability-service";
import {
  normalizeOpenRouterHttpError,
  OpenRouterImageClient,
  type OpenRouterFetch,
} from "@/lib/ai-image/providers/openrouter-client";
import { RiverflowOpenRouterProvider } from "@/lib/ai-image/providers/riverflow-openrouter-provider";
import { mapRiverflowOpenRouterRequest } from "@/lib/ai-image/providers/riverflow-request-mapper";
import {
  PolicyEnforcedReferencePreparer,
  type ReferenceAssetRecord,
} from "@/lib/ai-image/references/reference-preparer";
import { parseOpenRouterImageResponse } from "@/lib/ai-image/response/image-response-parser";
import type { RiverflowModel } from "@/lib/ai-image/riverflow-models";

const models: RiverflowModel[] = [
  "sourceful/riverflow-v2-fast",
  "sourceful/riverflow-v2-pro",
  "sourceful/riverflow-v2.5-fast",
  "sourceful/riverflow-v2.5-pro",
];

function endpoint(
  overrides: Partial<OpenRouterImageEndpointCapabilities> = {},
): OpenRouterImageEndpointCapabilities {
  return {
    provider_name: "Sourceful",
    provider_slug: "sourceful",
    provider_tag: "sourceful",
    supported_parameters: {
      resolution: { type: "enum", values: ["1K", "2K"] },
      size: { type: "enum", values: ["1K", "2K", "1024x1024"] },
      aspect_ratio: { type: "enum", values: ["1:1", "4:5"] },
      output_format: { type: "enum", values: ["png", "jpeg", "webp"] },
      n: { type: "range", min: 1, max: 1 },
      input_references: { type: "range", min: 0, max: 4 },
      background: { type: "enum", values: ["auto", "opaque"] },
      quality: { type: "enum", values: ["auto", "high"] },
    },
    allowed_passthrough_parameters: [
      "scoring_prompt",
      "scoring_rubric",
      "background_mode",
      "background_hex_color",
      "reasoning",
      "font_inputs",
    ],
    supports_streaming: false,
    pricing: [
      {
        billable: "output_image",
        unit: "image",
        cost_usd: 0.02,
        variant: "1K",
      },
      {
        billable: "output_image",
        unit: "image",
        cost_usd: 0.04,
        variant: "2K",
      },
    ],
    ...overrides,
  };
}

function request(
  overrides: Partial<AiImageGenerationRequest> = {},
): AiImageGenerationRequest {
  return {
    model: "sourceful/riverflow-v2.5-fast",
    prompt:
      "System constraints: preserve authenticity. Confirmed facts: approved only. Creative request: a product scene. Visual direction: editorial. Authenticity restrictions: do not alter packaging. Negative constraints: no logos.",
    candidateCount: 1,
    resolution: "1K",
    outputFormat: "png",
    idempotencyKey: "f2-mocked-request",
    metadata: { promptVersion: "f2-test-v1" },
    ...overrides,
  };
}

function jsonResponse(
  payload: unknown,
  status = 200,
  headers: Record<string, string> = {},
) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

function expectProviderCode(
  operation: () => unknown | Promise<unknown>,
  code: RiverflowProviderError["code"],
) {
  return Promise.resolve()
    .then(operation)
    .then(
      () => {
        throw new Error("Expected provider operation to fail.");
      },
      (error) => {
        expect(error).toBeInstanceOf(RiverflowProviderError);
        expect((error as RiverflowProviderError).code).toBe(code);
        return error as RiverflowProviderError;
      },
    );
}

let pngBase64 = "";
let jpegBase64 = "";
let webpBase64 = "";

beforeAll(async () => {
  const pixels = {
    create: {
      width: 2,
      height: 3,
      channels: 3 as const,
      background: { r: 25, g: 80, b: 140 },
    },
  };
  pngBase64 = (await sharp(pixels).png().toBuffer()).toString("base64");
  jpegBase64 = (await sharp(pixels).jpeg().toBuffer()).toString("base64");
  webpBase64 = (await sharp(pixels).webp().toBuffer()).toString("base64");
});

describe("OpenRouter capability discovery and cache", () => {
  it("discovers and normalizes the authoritative Sourceful endpoint", async () => {
    const client = {
      getImageModelEndpoints: vi.fn().mockResolvedValue({
        model: models[2],
        endpoints: [endpoint()],
      }),
    };
    const service = new OpenRouterCapabilityService(client);
    const result = await service.get(models[2]);
    expect(result.endpoint.provider_slug).toBe("sourceful");
    expect(result.capabilities.resolution).toEqual({
      type: "enum",
      values: ["1K", "2K"],
    });
  });

  it("reuses a successful cache entry within the bounded TTL", async () => {
    const client = {
      getImageModelEndpoints: vi.fn().mockResolvedValue({
        model: models[2],
        endpoints: [endpoint()],
      }),
    };
    const service = new OpenRouterCapabilityService(client, {
      ttlMs: 2_000,
      now: () => 100,
    });
    await service.get(models[2]);
    await service.get(models[2]);
    expect(client.getImageModelEndpoints).toHaveBeenCalledTimes(1);
  });

  it("refreshes capabilities after cache expiry", async () => {
    let now = 100;
    const client = {
      getImageModelEndpoints: vi.fn().mockResolvedValue({
        model: models[2],
        endpoints: [endpoint()],
      }),
    };
    const service = new OpenRouterCapabilityService(client, {
      ttlMs: 1_000,
      now: () => now,
    });
    await service.get(models[2]);
    now = 1_101;
    await service.get(models[2]);
    expect(client.getImageModelEndpoints).toHaveBeenCalledTimes(2);
  });

  it("supports explicit cache invalidation", async () => {
    const client = {
      getImageModelEndpoints: vi.fn().mockResolvedValue({
        model: models[2],
        endpoints: [endpoint()],
      }),
    };
    const service = new OpenRouterCapabilityService(client);
    await service.get(models[2]);
    service.invalidate(models[2]);
    await service.get(models[2]);
    service.invalidate();
    await service.get(models[2]);
    expect(client.getImageModelEndpoints).toHaveBeenCalledTimes(3);
  });

  it("does not cache endpoint discovery failures", async () => {
    const client = {
      getImageModelEndpoints: vi
        .fn()
        .mockRejectedValueOnce(new Error("temporary"))
        .mockResolvedValueOnce({
          model: models[2],
          endpoints: [endpoint()],
        }),
    };
    const service = new OpenRouterCapabilityService(client);
    await expect(service.get(models[2])).rejects.toMatchObject({
      code: "AI_IMAGE_CAPABILITIES_UNAVAILABLE",
    });
    await expect(service.get(models[2])).resolves.toMatchObject({
      model: models[2],
    });
    expect(client.getImageModelEndpoints).toHaveBeenCalledTimes(2);
  });

  it("rejects missing Sourceful endpoint metadata", async () => {
    const service = new OpenRouterCapabilityService({
      getImageModelEndpoints: vi.fn().mockResolvedValue({
        model: models[2],
        endpoints: [],
      }),
    });
    await expect(service.get(models[2])).rejects.toMatchObject({
      code: "AI_IMAGE_CAPABILITIES_UNAVAILABLE",
    });
  });

  it("enforces runtime n=1, reference limits, and passthrough allowlists", () => {
    const capabilities = normalizeOpenRouterEndpointCapabilities(
      models[2],
      endpoint({
        supported_parameters: {
          n: { type: "range", min: 1, max: 1 },
          input_references: { type: "range", min: 0, max: 1 },
        },
        allowed_passthrough_parameters: ["scoring_prompt"],
      }),
    );
    expect(() =>
      validateRiverflowImageRequest(
        request({
          candidateCount: 2,
          resolution: undefined,
          outputFormat: undefined,
        }),
        capabilities,
      ),
    ).toThrowError(
      expect.objectContaining({
        code: "AI_IMAGE_CANDIDATE_COUNT_NOT_SUPPORTED",
      }),
    );
    expect(() =>
      validateRiverflowImageRequest(
        request({
          resolution: undefined,
          outputFormat: undefined,
          referenceAssets: [
            { assetId: "one", role: "LOGO", order: 0 },
            { assetId: "two", role: "SCREENSHOT", order: 1 },
          ],
        }),
        capabilities,
      ),
    ).toThrowError(
      expect.objectContaining({ code: "AI_IMAGE_REFERENCE_LIMIT_EXCEEDED" }),
    );
    expect(() =>
      validateRiverflowImageRequest(
        request({
          resolution: undefined,
          outputFormat: undefined,
          providerOptions: { sourceful: { unknown: true } },
        }),
        capabilities,
      ),
    ).toThrowError(
      expect.objectContaining({
        code: "AI_IMAGE_PROVIDER_OPTION_NOT_SUPPORTED",
      }),
    );
  });

  it("rejects unsupported fields instead of dropping them", () => {
    const capabilities = normalizeOpenRouterEndpointCapabilities(
      models[2],
      endpoint({
        supported_parameters: {
          n: { type: "range", min: 1, max: 1 },
        },
      }),
    );
    expect(() =>
      validateRiverflowImageRequest(
        request({ resolution: "1K" }),
        capabilities,
      ),
    ).toThrowError(
      expect.objectContaining({
        code: "AI_IMAGE_RESOLUTION_NOT_SUPPORTED",
      }),
    );
  });
});

describe("Riverflow request mapping", () => {
  it.each(models)("maps the approved model %s without changing it", (model) => {
    const capabilities = normalizeOpenRouterEndpointCapabilities(
      model,
      endpoint(),
    );
    const validated = validateRiverflowImageRequest(
      request({ model }),
      capabilities,
    );
    const mapped = mapRiverflowOpenRouterRequest({
      request: validated,
      endpoint: endpoint(),
      providerReferences: [],
      safeReferenceMetadata: [],
      v25OptionsEnabled: true,
    });
    expect(mapped.body.model).toBe(model);
    expect(mapped.body.prompt).toBe(request().prompt);
  });

  it("maps a text-to-image 1K request", () => {
    const ep = endpoint();
    const validated = validateRiverflowImageRequest(
      request(),
      normalizeOpenRouterEndpointCapabilities(models[2], ep),
    );
    const mapped = mapRiverflowOpenRouterRequest({
      request: validated,
      endpoint: ep,
      providerReferences: [],
      safeReferenceMetadata: [],
      v25OptionsEnabled: false,
    });
    expect(mapped.body).toMatchObject({
      model: models[2],
      n: 1,
      resolution: "1K",
      output_format: "png",
      provider: { only: ["sourceful"], allow_fallbacks: false },
    });
    expect(mapped.body).not.toHaveProperty("input_references");
  });

  it("maps 2K and rejects unsupported 4K", () => {
    const ep = endpoint();
    const capabilities = normalizeOpenRouterEndpointCapabilities(models[2], ep);
    expect(
      validateRiverflowImageRequest(request({ resolution: "2K" }), capabilities)
        .resolution,
    ).toBe("2K");
    expect(() =>
      validateRiverflowImageRequest(
        request({ resolution: "4K" }),
        capabilities,
      ),
    ).toThrowError(
      expect.objectContaining({
        code: "AI_IMAGE_RESOLUTION_NOT_SUPPORTED",
      }),
    );
  });

  it("rejects conflicting size fields and unsupported output formats", () => {
    const capabilities = normalizeOpenRouterEndpointCapabilities(
      models[2],
      endpoint({
        supported_parameters: {
          resolution: { type: "enum", values: ["1K"] },
          size: { type: "enum", values: ["1K", "1024x1024"] },
          output_format: { type: "enum", values: ["jpeg"] },
          n: { type: "range", min: 1, max: 1 },
        },
      }),
    );
    expect(() =>
      validateRiverflowImageRequest(
        request({ size: "1024x1024", aspectRatio: "1:1" }),
        capabilities,
      ),
    ).toThrowError(expect.objectContaining({ code: "AI_IMAGE_SIZE_CONFLICT" }));
    expect(() =>
      validateRiverflowImageRequest(
        request({ outputFormat: "png" }),
        capabilities,
      ),
    ).toThrowError(
      expect.objectContaining({
        code: "AI_IMAGE_OUTPUT_FORMAT_NOT_SUPPORTED",
      }),
    );
  });

  it("maps one or multiple signed references and preserves safe roles", () => {
    const ep = endpoint();
    const validated = validateRiverflowImageRequest(
      request({
        referenceAssets: [
          { assetId: "asset-1", role: "AUTHENTIC_PRODUCT", order: 0 },
          { assetId: "asset-2", role: "LOGO", order: 1 },
        ],
      }),
      normalizeOpenRouterEndpointCapabilities(models[2], ep),
    );
    const mapped = mapRiverflowOpenRouterRequest({
      request: validated,
      endpoint: ep,
      providerReferences: [
        {
          assetId: "asset-1",
          role: "AUTHENTIC_PRODUCT",
          order: 0,
          signedUrl: "https://storage.test/one?token=secret",
        },
        {
          assetId: "asset-2",
          role: "LOGO",
          order: 1,
          signedUrl: "https://storage.test/two?token=secret",
        },
      ],
      safeReferenceMetadata: validated.referenceAssets ?? [],
      v25OptionsEnabled: false,
    });
    expect(mapped.body.input_references).toHaveLength(2);
    expect(mapped.safeReferenceMetadata).toEqual(validated.referenceAssets);
    expect(JSON.stringify(mapped.safeReferenceMetadata)).not.toContain(
      "token=secret",
    );
  });

  it("blocks V2.5 options behind the flag and always blocks custom fonts", () => {
    const ep = endpoint();
    const validated = validateRiverflowImageRequest(
      request({
        providerOptions: {
          sourceful: { scoring_prompt: "Prefer exact packaging." },
        },
      }),
      normalizeOpenRouterEndpointCapabilities(models[2], ep),
    );
    expectProviderCode(
      () =>
        mapRiverflowOpenRouterRequest({
          request: validated,
          endpoint: ep,
          providerReferences: [],
          safeReferenceMetadata: [],
          v25OptionsEnabled: false,
        }),
      "RIVERFLOW_OPTION_NOT_SUPPORTED",
    );
    const fontRequest = validateRiverflowImageRequest(
      request({
        providerOptions: { sourceful: { font_inputs: [] } },
      }),
      normalizeOpenRouterEndpointCapabilities(models[2], ep),
    );
    return expectProviderCode(
      () =>
        mapRiverflowOpenRouterRequest({
          request: fontRequest,
          endpoint: ep,
          providerReferences: [],
          safeReferenceMetadata: [],
          v25OptionsEnabled: true,
        }),
      "RIVERFLOW_OPTION_NOT_SUPPORTED",
    );
  });

  it("accepts a runtime-allowlisted, typed V2.5 option", () => {
    const ep = endpoint();
    const validated = validateRiverflowImageRequest(
      request({
        providerOptions: {
          sourceful: { scoring_prompt: "Prefer exact packaging." },
        },
      }),
      normalizeOpenRouterEndpointCapabilities(models[2], ep),
    );
    const mapped = mapRiverflowOpenRouterRequest({
      request: validated,
      endpoint: ep,
      providerReferences: [],
      safeReferenceMetadata: [],
      v25OptionsEnabled: true,
    });
    expect(mapped.body).toMatchObject({
      provider: {
        options: {
          sourceful: { scoring_prompt: "Prefer exact packaging." },
        },
      },
    });
  });

  it("rejects V2.5-only options on V2 and oversized request bodies", async () => {
    const ep = endpoint();
    const v2 = validateRiverflowImageRequest(
      request({
        model: models[0],
        providerOptions: { sourceful: { reasoning: "low" } },
      }),
      normalizeOpenRouterEndpointCapabilities(models[0], ep),
    );
    await expectProviderCode(
      () =>
        mapRiverflowOpenRouterRequest({
          request: v2,
          endpoint: ep,
          providerReferences: [],
          safeReferenceMetadata: [],
          v25OptionsEnabled: true,
        }),
      "RIVERFLOW_OPTION_NOT_SUPPORTED",
    );
    const valid = validateRiverflowImageRequest(
      request(),
      normalizeOpenRouterEndpointCapabilities(models[2], ep),
    );
    await expectProviderCode(
      () =>
        mapRiverflowOpenRouterRequest({
          request: valid,
          endpoint: ep,
          providerReferences: [],
          safeReferenceMetadata: [],
          v25OptionsEnabled: false,
          maximumRequestBytes: 10,
        }),
      "REQUEST_SIZE_EXCEEDED",
    );
  });
});

describe("reference preparation", () => {
  const baseAsset: ReferenceAssetRecord = {
    id: "asset-1",
    workspaceId: "workspace-1",
    brandId: "brand-1",
    approvalStatus: "APPROVED",
    eligibilityStatus: "READY_TO_USE",
    doNotUse: false,
    mimeType: "image/png",
    storageBucket: "private",
    storagePath: "workspaces/workspace-1/asset-1.png",
  };

  function preparer(overrides: Partial<ReferenceAssetRecord> = {}) {
    const asset = { ...baseAsset, ...overrides };
    return new PolicyEnforcedReferencePreparer(
      { workspaceId: "workspace-1", brandId: "brand-1" },
      {
        resolveAsset: vi.fn().mockResolvedValue(asset),
        createSignedUrl: vi
          .fn()
          .mockResolvedValue("https://storage.test/asset?token=very-secret"),
      },
    );
  }

  const refs = [{ assetId: "asset-1", role: "LOGO" as const, order: 0 }];

  it("accepts an approved, ready, same-tenant asset", async () => {
    const result = await preparer().prepare(refs, 4);
    expect(result.providerReferences[0]).toMatchObject({
      assetId: "asset-1",
      role: "LOGO",
    });
    expect(result.safeMetadata).toEqual(refs);
    expect(JSON.stringify(result.safeMetadata)).not.toContain("very-secret");
  });

  it.each([
    ["PENDING", "REFERENCE_ASSET_NOT_APPROVED"],
    ["REJECTED", "REFERENCE_ASSET_NOT_APPROVED"],
  ] as const)("rejects an %s asset", async (approvalStatus, code) => {
    await expectProviderCode(
      () => preparer({ approvalStatus }).prepare(refs, 4),
      code,
    );
  });

  it("rejects Do not use and not-ready assets", async () => {
    await expectProviderCode(
      () => preparer({ doNotUse: true }).prepare(refs, 4),
      "REFERENCE_ASSET_DO_NOT_USE",
    );
    await expectProviderCode(
      () => preparer({ eligibilityStatus: "NEEDS_REVIEW" }).prepare(refs, 4),
      "REFERENCE_ASSET_NOT_READY",
    );
  });

  it("rejects cross-tenant and missing assets", async () => {
    await expectProviderCode(
      () => preparer({ workspaceId: "another-workspace" }).prepare(refs, 4),
      "REFERENCE_ASSET_CROSS_TENANT",
    );
    const missing = new PolicyEnforcedReferencePreparer(
      { workspaceId: "workspace-1", brandId: "brand-1" },
      {
        resolveAsset: vi.fn().mockResolvedValue(null),
        createSignedUrl: vi.fn(),
      },
    );
    await expectProviderCode(
      () => missing.prepare(refs, 4),
      "REFERENCE_ASSET_NOT_FOUND",
    );
  });

  it("enforces the runtime reference limit before resolution", async () => {
    await expectProviderCode(
      () => preparer().prepare([...refs, ...refs], 1),
      "REFERENCE_LIMIT_EXCEEDED",
    );
  });
});

describe("OpenRouter response parsing", () => {
  it.each([
    ["PNG", () => pngBase64, "image/png"],
    ["JPEG", () => jpegBase64, "image/jpeg"],
    ["WebP", () => webpBase64, "image/webp"],
  ] as const)(
    "parses valid %s base64 from actual bytes",
    async (_, encoded, mime) => {
      const result = await parseOpenRouterImageResponse(
        { data: [{ b64_json: encoded() }] },
        { model: models[2] },
      );
      expect(result.outputs[0]).toMatchObject({
        mimeType: mime,
        width: 2,
        height: 3,
      });
      expect(result.outputs[0].checksumSha256).toMatch(/^[a-f0-9]{64}$/);
    },
  );

  it("parses multiple returned data entries", async () => {
    const result = await parseOpenRouterImageResponse(
      {
        data: [{ b64_json: pngBase64 }, { b64_json: jpegBase64 }],
      },
      { model: models[3] },
    );
    expect(result.outputs).toHaveLength(2);
  });

  it("rejects empty data and missing b64_json", async () => {
    await expectProviderCode(
      () => parseOpenRouterImageResponse({ data: [] }, { model: models[2] }),
      "OUTPUT_MISSING",
    );
    await expectProviderCode(
      () => parseOpenRouterImageResponse({ data: [{}] }, { model: models[2] }),
      "OUTPUT_MISSING",
    );
  });

  it("rejects malformed base64 and invalid MIME bytes", async () => {
    await expectProviderCode(
      () =>
        parseOpenRouterImageResponse(
          { data: [{ b64_json: "not!base64" }] },
          { model: models[2] },
        ),
      "OUTPUT_DECODE_FAILED",
    );
    await expectProviderCode(
      () =>
        parseOpenRouterImageResponse(
          {
            data: [{ b64_json: Buffer.from("plain text").toString("base64") }],
          },
          { model: models[2] },
        ),
      "OUTPUT_INVALID_MIME",
    );
  });

  it("rejects invalid or zero dimensions", async () => {
    const fakeJpeg = Buffer.from([0xff, 0xd8, 0xff, 0, 1, 2]).toString(
      "base64",
    );
    await expectProviderCode(
      () =>
        parseOpenRouterImageResponse(
          { data: [{ b64_json: fakeJpeg }] },
          { model: models[2] },
        ),
      "OUTPUT_INVALID_DIMENSIONS",
    );
    await expectProviderCode(
      () =>
        parseOpenRouterImageResponse(
          { data: [{ b64_json: pngBase64 }] },
          {
            model: models[2],
            inspectImage: async () => ({ width: 0, height: 10 }),
          },
        ),
      "OUTPUT_INVALID_DIMENSIONS",
    );
  });

  it("rejects oversized decoded output", async () => {
    await expectProviderCode(
      () =>
        parseOpenRouterImageResponse(
          { data: [{ b64_json: pngBase64 }] },
          { model: models[2], maximumOutputBytes: 5 },
        ),
      "OUTPUT_TOO_LARGE",
    );
  });

  it("captures final USD cost, resolution and output count", async () => {
    const result = await parseOpenRouterImageResponse(
      {
        data: [{ b64_json: pngBase64 }],
        usage: {
          prompt_tokens: 2,
          completion_tokens: 3,
          total_tokens: 5,
          cost: 0.019,
          unsafe_extra: "not returned",
        },
      },
      { model: models[2], resolution: "2K" },
    );
    expect(result.actualCost).toEqual({
      kind: "ACTUAL",
      amount: 0.019,
      currency: "USD",
      pricingSource: "PROVIDER_USAGE",
      pricingLines: [],
      isFinal: true,
      model: models[2],
      resolution: "2K",
      outputCount: 1,
    });
    expect(result.safeUsage).not.toHaveProperty("unsafe_extra");
  });

  it("returns a safe warning without inventing absent cost", async () => {
    const result = await parseOpenRouterImageResponse(
      { data: [{ b64_json: pngBase64 }], usage: { total_tokens: 5 } },
      { model: models[2] },
    );
    expect(result.actualCost).toBeUndefined();
    expect(result.warnings).toEqual([
      expect.objectContaining({ code: "PROVIDER_COST_UNAVAILABLE" }),
    ]);
  });
});

describe("OpenRouter client errors and adapter integration", () => {
  it("requires an API key before making a request", async () => {
    const fetchImpl = vi.fn();
    const client = new OpenRouterImageClient({ fetchImpl });
    await expectProviderCode(
      () => client.generateImage({ model: models[2], prompt: "safe" }),
      "OPENROUTER_API_KEY_MISSING",
    );
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it.each([
    [401, "OPENROUTER_AUTH_FAILED", false],
    [403, "OPENROUTER_AUTH_FAILED", false],
    [402, "PROVIDER_COST_UNAVAILABLE", false],
    [400, "OPENROUTER_BAD_REQUEST", false],
    [500, "OPENROUTER_PROVIDER_UNAVAILABLE", true],
    [503, "OPENROUTER_PROVIDER_UNAVAILABLE", true],
  ] as const)("normalizes HTTP %s", (status, code, retryable) => {
    const error = normalizeOpenRouterHttpError({ status });
    expect(error).toMatchObject({ code, details: { retryable } });
    expect(error.message).not.toContain("<");
  });

  it("normalizes 429 with retry-after and moderation rejection", () => {
    const limited = normalizeOpenRouterHttpError({
      status: 429,
      retryAfter: "3",
    });
    expect(limited).toMatchObject({
      code: "OPENROUTER_RATE_LIMITED",
      details: { retryable: true, retryAfterMs: 3_000 },
    });
    const moderated = normalizeOpenRouterHttpError({
      status: 400,
      payload: {
        error: {
          code: "content_policy_violation",
          message: "raw upstream content",
        },
      },
    });
    expect(moderated.code).toBe("MODERATION_REJECTED");
    expect(moderated.message).not.toContain("raw upstream content");
  });

  it("normalizes timeout and malformed successful JSON", async () => {
    const timeoutFetch = vi
      .fn()
      .mockRejectedValue(
        Object.assign(new Error("secret timeout"), { name: "TimeoutError" }),
      );
    const timed = new OpenRouterImageClient({
      apiKey: "sk-or-mocked-valid-api-key",
      fetchImpl: timeoutFetch,
    });
    await expectProviderCode(
      () => timed.generateImage({ model: models[2], prompt: "safe" }),
      "OPENROUTER_TIMEOUT",
    );

    const malformed = new OpenRouterImageClient({
      apiKey: "sk-or-mocked-valid-api-key",
      fetchImpl: vi
        .fn()
        .mockResolvedValue(new Response("not json", { status: 200 })),
    });
    await expectProviderCode(
      () => malformed.generateImage({ model: models[2], prompt: "safe" }),
      "OPENROUTER_PROVIDER_UNAVAILABLE",
    );
  });

  it("uses the dedicated endpoints API and configured attribution headers", async () => {
    const fetchImpl = vi
      .fn<OpenRouterFetch>()
      .mockResolvedValue(
        jsonResponse({ id: models[2], endpoints: [endpoint()] }),
      );
    const client = new OpenRouterImageClient({
      apiKey: "sk-or-mocked-valid-api-key",
      siteUrl: "https://brandforge.test",
      appName: "BrandForge Tests",
      fetchImpl,
    });
    await client.getImageModelEndpoints(models[2]);
    const [url, init] = fetchImpl.mock.calls[0];
    expect(String(url)).toContain(
      "/api/v1/images/models/sourceful/riverflow-v2.5-fast/endpoints",
    );
    expect(init?.headers).toMatchObject({
      Authorization: "Bearer sk-or-mocked-valid-api-key",
      "HTTP-Referer": "https://brandforge.test",
      "X-Title": "BrandForge Tests",
    });
  });

  it("runs an in-memory mocked generation without leaking prompt or signed URL", async () => {
    const logs: Array<Record<string, unknown>> = [];
    const fetchImpl = vi.fn<OpenRouterFetch>(async (url, init) => {
      if (String(url).endsWith("/endpoints"))
        return jsonResponse({ id: models[2], endpoints: [endpoint()] });
      const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
      expect(body.prompt).toBe(request().prompt);
      return jsonResponse(
        {
          id: "gen-safe-id",
          data: [{ b64_json: pngBase64 }],
          usage: { cost: 0.019, total_tokens: 12 },
        },
        200,
        { "x-request-id": "req-safe-id" },
      );
    });
    const client = new OpenRouterImageClient({
      apiKey: "sk-or-mocked-valid-api-key",
      fetchImpl,
    });
    const referencePreparer = {
      prepare: vi.fn().mockResolvedValue({
        providerReferences: [
          {
            assetId: "asset-1",
            role: "AUTHENTIC_PRODUCT",
            order: 0,
            signedUrl: "https://storage.test/asset?token=very-secret",
          },
        ],
        safeMetadata: [
          { assetId: "asset-1", role: "AUTHENTIC_PRODUCT", order: 0 },
        ],
      }),
    };
    const provider = new RiverflowOpenRouterProvider({
      client,
      capabilities: new OpenRouterCapabilityService(client),
      referencePreparer,
      v25OptionsEnabled: false,
      logger: {
        info: (_, metadata) => logs.push(metadata),
        warn: (_, metadata) => logs.push(metadata),
      },
      now: (() => {
        let now = 100;
        return () => (now += 25);
      })(),
    });
    const result = await provider.generate(
      request({
        referenceAssets: [
          { assetId: "asset-1", role: "AUTHENTIC_PRODUCT", order: 0 },
        ],
      }),
    );
    expect(result).toMatchObject({
      provider: "openrouter",
      model: models[2],
      providerRequestId: "req-safe-id",
      actualCost: { amount: 0.019, currency: "USD", isFinal: true },
      metadata: {
        referenceAssets: [
          { assetId: "asset-1", role: "AUTHENTIC_PRODUCT", order: 0 },
        ],
      },
    });
    const serializedLogs = JSON.stringify(logs);
    expect(serializedLogs).not.toContain(request().prompt);
    expect(serializedLogs).not.toContain("very-secret");
  });
});

describe("F2 production compatibility", () => {
  function source(path: string) {
    return readFileSync(new URL(path, import.meta.url), "utf8");
  }

  it("does not wire Riverflow into current customer generation providers", () => {
    expect(source("../../lib/ai/providers.ts").toLowerCase()).not.toContain(
      "riverflow",
    );
    expect(
      source("../../lib/brandforge/provider-registry.ts").toLowerCase(),
    ).not.toContain("riverflow");
  });

  it("adds no database or persistence access to the F2 adapter area", () => {
    const f2 = [
      "../../lib/ai-image/providers/openrouter-client.ts",
      "../../lib/ai-image/providers/openrouter-capability-service.ts",
      "../../lib/ai-image/providers/riverflow-request-mapper.ts",
      "../../lib/ai-image/providers/riverflow-openrouter-provider.ts",
      "../../lib/ai-image/references/reference-preparer.ts",
      "../../lib/ai-image/response/image-response-parser.ts",
    ]
      .map(source)
      .join("\n")
      .toLowerCase();
    expect(f2).not.toContain("createsupabase");
    expect(f2).not.toContain("@/lib/supabase");
    expect(f2).not.toContain("@supabase/");
    expect(f2).not.toMatch(/\.from\(["'][a-z_]+["']\)/);
    expect(f2).not.toContain(".insert(");
    expect(f2).not.toContain(".upload(");
  });

  it("does not add Riverflow to production customer actions", () => {
    const create = source("../../app/actions/creatives.ts").toLowerCase();
    const campaigns = source(
      "../../app/actions/campaign-creation.ts",
    ).toLowerCase();
    expect(create).not.toContain("riverflow");
    expect(campaigns).not.toContain("riverflow");
  });
});
