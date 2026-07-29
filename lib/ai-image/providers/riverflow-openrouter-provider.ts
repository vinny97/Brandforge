import "server-only";

import type {
  AiImageCostEstimate,
  AiImageGenerationRequest,
  AiImageGenerationResult,
  AiImageModelCapabilities,
  AiImageProvider,
  AiImagePricingLine,
} from "../contracts";
import {
  AiImageValidationError,
  RiverflowProviderError,
  riverflowError,
} from "../errors";
import { validateRiverflowImageRequest } from "../capability-validator";
import { getRiverflowServerConfig } from "../riverflow-config";
import {
  requireRiverflowModel,
  type RiverflowModel,
} from "../riverflow-models";
import {
  NoReferencePreparer,
  type AiImageReferencePreparer,
} from "../references/reference-preparer";
import { parseOpenRouterImageResponse } from "../response/image-response-parser";
import {
  OpenRouterCapabilityService,
  type RiverflowEndpointCapabilities,
} from "./openrouter-capability-service";
import {
  OpenRouterImageClient,
  type SafeProviderLogger,
} from "./openrouter-client";
import { mapRiverflowOpenRouterRequest } from "./riverflow-request-mapper";

function maximumReferences(capabilities: AiImageModelCapabilities) {
  const descriptor = capabilities.referenceCount;
  if (!descriptor) return 0;
  if (descriptor.type === "range") return descriptor.max;
  if (descriptor.type === "enum")
    return Math.max(
      0,
      ...descriptor.values
        .map(Number)
        .filter((value) => Number.isInteger(value) && value >= 0),
    );
  return 1;
}

function normalizeValidationError(error: unknown): never {
  if (!(error instanceof AiImageValidationError)) throw error;
  if (error.code === "AI_IMAGE_MODEL_NOT_ALLOWED")
    throw riverflowError(
      "RIVERFLOW_MODEL_NOT_ALLOWED",
      "The requested Riverflow model is not allowlisted.",
    );
  if (error.code === "AI_IMAGE_PROVIDER_OPTION_NOT_SUPPORTED")
    throw riverflowError(
      "RIVERFLOW_OPTION_NOT_SUPPORTED",
      "A requested Riverflow provider option is not supported.",
    );
  if (error.code === "AI_IMAGE_REFERENCE_LIMIT_EXCEEDED")
    throw riverflowError(
      "REFERENCE_LIMIT_EXCEEDED",
      "The selected endpoint does not support this many references.",
    );
  throw error;
}

function pricingLines(
  endpoint: RiverflowEndpointCapabilities["endpoint"],
): AiImagePricingLine[] {
  return (endpoint.pricing ?? []).flatMap((line) => {
    const amount = Number(line.cost_usd);
    if (!Number.isFinite(amount) || amount < 0) return [];
    return [
      {
        billable: line.billable,
        unit: line.unit,
        amount,
        currency: "USD",
        ...(line.variant ? { variant: line.variant } : {}),
      },
    ];
  });
}

function estimateFromPricing(
  request: AiImageGenerationRequest & { model: RiverflowModel },
  endpoint: RiverflowEndpointCapabilities["endpoint"],
): AiImageCostEstimate {
  const lines = pricingLines(endpoint);
  const matching = lines.filter(
    (line) =>
      !line.variant ||
      !request.resolution ||
      line.variant.toLowerCase() === request.resolution.toLowerCase(),
  );
  const outputImageLines = matching.filter(
    (line) => line.billable === "output_image" && line.unit === "image",
  );
  const amount = outputImageLines.length
    ? outputImageLines.reduce((total, line) => total + line.amount, 0) *
      request.candidateCount
    : null;
  return {
    kind: "ESTIMATE",
    amount,
    currency: "USD",
    pricingSource: amount === null ? "UNAVAILABLE" : "RUNTIME_ENDPOINT",
    pricingLines: matching,
    isFinal: false,
    model: request.model,
    resolution: request.resolution,
    outputCount: request.candidateCount,
  };
}

function bodyRequestId(payload: unknown) {
  if (!payload || typeof payload !== "object") return undefined;
  const root = payload as Record<string, unknown>;
  for (const key of ["id", "request_id", "requestId"])
    if (typeof root[key] === "string") return root[key] as string;
  return undefined;
}

export type RiverflowOpenRouterProviderDependencies = {
  client: OpenRouterImageClient;
  capabilities: OpenRouterCapabilityService;
  referencePreparer?: AiImageReferencePreparer;
  v25OptionsEnabled?: boolean;
  maximumOutputBytes?: number;
  logger?: SafeProviderLogger;
  now?: () => number;
};

export class RiverflowOpenRouterProvider implements AiImageProvider {
  private readonly referencePreparer: AiImageReferencePreparer;
  private readonly now: () => number;

  constructor(
    private readonly dependencies: RiverflowOpenRouterProviderDependencies,
  ) {
    this.referencePreparer =
      dependencies.referencePreparer ?? new NoReferencePreparer();
    this.now = dependencies.now ?? Date.now;
  }

  async getCapabilities(model: string) {
    return (await this.dependencies.capabilities.get(model)).capabilities;
  }

  async estimateCost(request: AiImageGenerationRequest) {
    let endpoint: RiverflowEndpointCapabilities;
    try {
      endpoint = await this.dependencies.capabilities.get(request.model);
      const validated = validateRiverflowImageRequest(
        request,
        endpoint.capabilities,
      );
      return estimateFromPricing(validated, endpoint.endpoint);
    } catch (error) {
      return normalizeValidationError(error);
    }
  }

  async generate(
    request: AiImageGenerationRequest,
  ): Promise<AiImageGenerationResult> {
    const startedAt = this.now();
    let model: RiverflowModel;
    let endpoint: RiverflowEndpointCapabilities;
    try {
      model = requireRiverflowModel(request.model);
      endpoint = await this.dependencies.capabilities.get(model);
      const validated = validateRiverflowImageRequest(
        request,
        endpoint.capabilities,
      );
      const references = await this.referencePreparer.prepare(
        validated.referenceAssets ?? [],
        maximumReferences(endpoint.capabilities),
      );
      const mapped = mapRiverflowOpenRouterRequest({
        request: validated,
        endpoint: endpoint.endpoint,
        providerReferences: references.providerReferences,
        safeReferenceMetadata: references.safeMetadata,
        v25OptionsEnabled: Boolean(this.dependencies.v25OptionsEnabled),
      });
      const response = await this.dependencies.client.generateImage(
        mapped.body,
      );
      const parsed = await parseOpenRouterImageResponse(response.payload, {
        model,
        resolution: validated.resolution ?? validated.size,
        maximumOutputBytes: this.dependencies.maximumOutputBytes,
      });
      const providerRequestId =
        response.providerRequestId ?? bodyRequestId(response.payload);
      const durationMs = Math.max(0, this.now() - startedAt);
      this.dependencies.logger?.info?.("Riverflow image generation completed", {
        model,
        promptVersion:
          typeof request.metadata?.promptVersion === "string"
            ? request.metadata.promptVersion
            : "unspecified",
        promptCharacters: request.prompt.length,
        referenceCount: references.safeMetadata.length,
        requestId: providerRequestId,
        durationMs,
      });
      return {
        provider: "openrouter",
        model,
        providerRequestId,
        outputs: parsed.outputs,
        actualCost: parsed.actualCost,
        durationMs,
        metadata: {
          referenceAssets: references.safeMetadata,
          warnings: parsed.warnings,
          usage: parsed.safeUsage,
          requestBytes: mapped.requestBytes,
          promptVersion:
            typeof request.metadata?.promptVersion === "string"
              ? request.metadata.promptVersion
              : undefined,
        },
      };
    } catch (error) {
      let normalized: unknown = error;
      try {
        normalizeValidationError(error);
      } catch (mapped) {
        normalized = mapped;
      }
      const safeCode =
        normalized instanceof RiverflowProviderError
          ? normalized.code
          : normalized instanceof AiImageValidationError
            ? normalized.code
            : "OPENROUTER_PROVIDER_UNAVAILABLE";
      this.dependencies.logger?.warn?.("Riverflow image generation failed", {
        model: request.model,
        promptCharacters: request.prompt.length,
        referenceCount: request.referenceAssets?.length ?? 0,
        failureCode: safeCode,
        durationMs: Math.max(0, this.now() - startedAt),
      });
      throw normalized;
    }
  }
}

export function createRiverflowOpenRouterProvider(input: {
  referencePreparer?: AiImageReferencePreparer;
  fetchImpl?: ConstructorParameters<
    typeof OpenRouterImageClient
  >[0]["fetchImpl"];
  logger?: SafeProviderLogger;
  environment?: NodeJS.ProcessEnv | Record<string, string | undefined>;
}) {
  const environment = input.environment ?? process.env;
  const config = getRiverflowServerConfig(environment);
  const client = new OpenRouterImageClient({
    apiKey: config.apiKey,
    siteUrl: environment.OPENROUTER_SITE_URL,
    appName: environment.OPENROUTER_APP_NAME ?? "BrandForge",
    timeoutMs: Number(environment.OPENAI_REQUEST_TIMEOUT_MS ?? 120_000),
    fetchImpl: input.fetchImpl,
    logger: input.logger,
  });
  return new RiverflowOpenRouterProvider({
    client,
    capabilities: new OpenRouterCapabilityService(client),
    referencePreparer: input.referencePreparer,
    v25OptionsEnabled: config.features.v25Options,
    logger: input.logger,
  });
}
