import "server-only";

import type { AiImageGenerationRequest } from "../contracts";
import { riverflowError } from "../errors";
import type { OpenRouterImageEndpointCapabilities } from "../openrouter-capabilities";
import type { RiverflowModel } from "../riverflow-models";
import type {
  PreparedProviderReference,
  SafeReferenceMetadata,
} from "../references/reference-preparer";

export const SOURCEFUL_MAX_REQUEST_BYTES = 4_500_000;

const V25_OPTIONS = new Set([
  "font_inputs",
  "scoring_prompt",
  "scoring_rubric",
  "background_mode",
  "background_hex_color",
  "reasoning",
]);

function validScoringRubric(value: unknown) {
  if (typeof value === "string")
    return value.length > 0 && value.length <= 4_000;
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.length <= 20 &&
    value.every(
      (item) =>
        typeof item === "string" && item.length > 0 && item.length <= 500,
    )
  );
}

function validateV25Option(name: string, value: unknown) {
  if (name === "font_inputs") return false;
  if (name === "scoring_prompt")
    return (
      typeof value === "string" && value.length > 0 && value.length <= 4_000
    );
  if (name === "scoring_rubric") return validScoringRubric(value);
  if (name === "background_mode")
    return ["original", "transparent", "solid"].includes(String(value));
  if (name === "background_hex_color")
    return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
  if (name === "reasoning") {
    if (["low", "medium", "high", "xhigh"].includes(String(value))) return true;
    if (!value || typeof value !== "object" || Array.isArray(value))
      return false;
    const record = value as Record<string, unknown>;
    return (
      Object.keys(record).every((key) => key === "effort") &&
      ["low", "medium", "high", "xhigh"].includes(String(record.effort))
    );
  }
  return false;
}

function validatedProviderOptions(input: {
  request: AiImageGenerationRequest & { model: RiverflowModel };
  endpoint: OpenRouterImageEndpointCapabilities;
  v25OptionsEnabled: boolean;
}) {
  const requested =
    input.request.providerOptions?.[input.endpoint.provider_slug] ?? {};
  if (!Object.keys(requested).length) return undefined;
  const allowed = new Set(input.endpoint.allowed_passthrough_parameters ?? []);
  const isV25 = input.request.model.includes("riverflow-v2.5-");
  for (const [name, value] of Object.entries(requested)) {
    if (!allowed.has(name))
      throw riverflowError(
        "RIVERFLOW_OPTION_NOT_SUPPORTED",
        `The selected endpoint does not support provider option ${name}.`,
      );
    if (V25_OPTIONS.has(name)) {
      if (!isV25 || !input.v25OptionsEnabled || !validateV25Option(name, value))
        throw riverflowError(
          "RIVERFLOW_OPTION_NOT_SUPPORTED",
          `Provider option ${name} is not enabled or valid for this model.`,
        );
    } else {
      throw riverflowError(
        "RIVERFLOW_OPTION_NOT_SUPPORTED",
        `Provider option ${name} has no approved BrandForge value contract.`,
      );
    }
  }
  return requested;
}

export function mapRiverflowOpenRouterRequest(input: {
  request: AiImageGenerationRequest & { model: RiverflowModel };
  endpoint: OpenRouterImageEndpointCapabilities;
  providerReferences: PreparedProviderReference[];
  safeReferenceMetadata: SafeReferenceMetadata[];
  v25OptionsEnabled: boolean;
  maximumRequestBytes?: number;
}) {
  const body: Record<string, unknown> = {
    model: input.request.model,
    prompt: input.request.prompt,
    n: input.request.candidateCount,
  };
  if (input.request.resolution) body.resolution = input.request.resolution;
  if (input.request.size) body.size = input.request.size;
  if (input.request.aspectRatio) body.aspect_ratio = input.request.aspectRatio;
  if (input.request.outputFormat)
    body.output_format = input.request.outputFormat;
  if (input.request.background) body.background = input.request.background;
  if (input.request.quality) body.quality = input.request.quality;
  if (input.request.stream !== undefined) body.stream = input.request.stream;
  if (input.providerReferences.length)
    body.input_references = input.providerReferences.map((reference) => ({
      type: "image_url",
      image_url: { url: reference.signedUrl },
    }));

  const options = validatedProviderOptions(input);
  body.provider = {
    only: [input.endpoint.provider_tag ?? input.endpoint.provider_slug],
    allow_fallbacks: false,
    ...(options
      ? { options: { [input.endpoint.provider_slug]: options } }
      : {}),
  };
  const requestBytes = Buffer.byteLength(JSON.stringify(body), "utf8");
  if (requestBytes > (input.maximumRequestBytes ?? SOURCEFUL_MAX_REQUEST_BYTES))
    throw riverflowError(
      "REQUEST_SIZE_EXCEEDED",
      "The Riverflow request exceeded Sourceful's safe request-size limit.",
    );
  return {
    body,
    requestBytes,
    safeReferenceMetadata: input.safeReferenceMetadata,
  };
}
