import type {
  AiImageCapabilityDescriptor,
  AiImageModelCapabilities,
} from "./contracts";
import { AiImageValidationError } from "./errors";
import { requireRiverflowModel, type RiverflowModel } from "./riverflow-models";

export type OpenRouterCapabilityDescriptor =
  | {
      type: "enum";
      values: Array<string | number>;
    }
  | {
      type: "range";
      min: number;
      max: number;
    }
  | {
      type: "boolean";
    };

export type OpenRouterImageParameter =
  | "resolution"
  | "size"
  | "aspect_ratio"
  | "output_format"
  | "n"
  | "input_references"
  | "background"
  | "quality"
  | "stream";

export type OpenRouterImageEndpointCapabilities = {
  provider_name?: string;
  provider_slug: string;
  provider_tag?: string | null;
  supported_parameters?: Partial<
    Record<OpenRouterImageParameter, OpenRouterCapabilityDescriptor>
  > &
    Record<string, OpenRouterCapabilityDescriptor | undefined>;
  allowed_passthrough_parameters?: string[];
  supports_streaming?: boolean;
  pricing?: Array<{
    billable: string;
    unit: string;
    cost_usd: number | string;
    variant?: string;
  }>;
};

function copyDescriptor(
  descriptor: OpenRouterCapabilityDescriptor | undefined,
): AiImageCapabilityDescriptor | undefined {
  if (!descriptor) return undefined;
  if (descriptor.type === "enum")
    return { type: "enum", values: [...descriptor.values] };
  if (descriptor.type === "range")
    return { type: "range", min: descriptor.min, max: descriptor.max };
  return { type: "boolean" };
}

export function normalizeOpenRouterEndpointCapabilities(
  model: string,
  endpoint: OpenRouterImageEndpointCapabilities | null | undefined,
): AiImageModelCapabilities & { model: RiverflowModel } {
  const allowedModel = requireRiverflowModel(model);
  if (!endpoint)
    throw new AiImageValidationError(
      "AI_IMAGE_CAPABILITIES_UNAVAILABLE",
      "No runtime endpoint capabilities are available for this model.",
    );
  const parameters = endpoint.supported_parameters ?? {};
  return {
    model: allowedModel,
    resolution: copyDescriptor(parameters.resolution),
    size: copyDescriptor(parameters.size),
    aspectRatio: copyDescriptor(parameters.aspect_ratio),
    outputFormat: copyDescriptor(parameters.output_format),
    candidateCount: copyDescriptor(parameters.n),
    referenceCount: copyDescriptor(parameters.input_references),
    background: copyDescriptor(parameters.background),
    quality: copyDescriptor(parameters.quality),
    streaming:
      copyDescriptor(parameters.stream) ??
      (endpoint.supports_streaming ? { type: "boolean" } : undefined),
    providerOptions: {
      [endpoint.provider_slug]: [
        ...(endpoint.allowed_passthrough_parameters ?? []),
      ],
    },
    source: "RUNTIME_ENDPOINT",
  };
}
