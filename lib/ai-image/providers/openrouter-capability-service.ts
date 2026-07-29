import "server-only";

import type { AiImageModelCapabilities } from "../contracts";
import { AiImageValidationError } from "../errors";
import {
  normalizeOpenRouterEndpointCapabilities,
  type OpenRouterImageEndpointCapabilities,
} from "../openrouter-capabilities";
import {
  requireRiverflowModel,
  type RiverflowModel,
} from "../riverflow-models";
import type { OpenRouterImageClient } from "./openrouter-client";

const MIN_CAPABILITY_TTL_MS = 1_000;
const MAX_CAPABILITY_TTL_MS = 5 * 60_000;

export type RiverflowEndpointCapabilities = {
  model: RiverflowModel;
  capabilities: AiImageModelCapabilities & { model: RiverflowModel };
  endpoint: OpenRouterImageEndpointCapabilities;
  fetchedAt: number;
};

type CacheEntry = {
  value: RiverflowEndpointCapabilities;
  expiresAt: number;
};

export class OpenRouterCapabilityService {
  private readonly cache = new Map<RiverflowModel, CacheEntry>();
  private readonly ttlMs: number;

  constructor(
    private readonly client: Pick<
      OpenRouterImageClient,
      "getImageModelEndpoints"
    >,
    options: { ttlMs?: number; now?: () => number } = {},
  ) {
    this.ttlMs = Math.min(
      MAX_CAPABILITY_TTL_MS,
      Math.max(MIN_CAPABILITY_TTL_MS, options.ttlMs ?? 60_000),
    );
    this.now = options.now ?? Date.now;
  }

  private readonly now: () => number;

  invalidate(model?: string) {
    if (!model) {
      this.cache.clear();
      return;
    }
    this.cache.delete(requireRiverflowModel(model));
  }

  async get(model: string): Promise<RiverflowEndpointCapabilities> {
    let allowedModel: RiverflowModel;
    try {
      allowedModel = requireRiverflowModel(model);
    } catch {
      throw new AiImageValidationError(
        "AI_IMAGE_MODEL_NOT_ALLOWED",
        "The requested image model is not allowlisted.",
      );
    }
    const now = this.now();
    const cached = this.cache.get(allowedModel);
    if (cached && cached.expiresAt > now) return cached.value;
    if (cached) this.cache.delete(allowedModel);

    try {
      const discovered = await this.client.getImageModelEndpoints(allowedModel);
      const endpoint = discovered.endpoints.find(
        (item) =>
          item.provider_slug.toLowerCase() === "sourceful" ||
          item.provider_tag?.toLowerCase() === "sourceful",
      );
      if (!endpoint)
        throw new Error("Sourceful endpoint metadata was not returned.");
      const value = {
        model: allowedModel,
        capabilities: normalizeOpenRouterEndpointCapabilities(
          allowedModel,
          endpoint,
        ),
        endpoint,
        fetchedAt: now,
      };
      this.cache.set(allowedModel, {
        value,
        expiresAt: now + this.ttlMs,
      });
      return value;
    } catch (error) {
      if (
        error instanceof AiImageValidationError &&
        error.code === "AI_IMAGE_MODEL_NOT_ALLOWED"
      )
        throw error;
      throw new AiImageValidationError(
        "AI_IMAGE_CAPABILITIES_UNAVAILABLE",
        "Current OpenRouter endpoint capabilities could not be validated.",
      );
    }
  }
}
