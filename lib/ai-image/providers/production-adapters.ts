import "server-only";

import OpenAI from "openai";
import sharp from "sharp";

import { RiverflowProviderError } from "../errors";
import { createRiverflowOpenRouterProvider } from "./riverflow-openrouter-provider";
import {
  ProductionImageProviderError,
  type ProductionImageProvider,
  type ProductionImageRequest,
} from "./production-types";

export function createRiverflowProductionAdapter(
  environment: NodeJS.ProcessEnv = process.env,
): ProductionImageProvider {
  return {
    name: "riverflow",
    async generate(request: ProductionImageRequest) {
      const startedAt = Date.now();
      try {
        const provider = createRiverflowOpenRouterProvider({ environment });
        const model = environment.RIVERFLOW_STANDARD_MODEL;
        if (!model)
          throw new ProductionImageProviderError(
            "CONFIGURATION",
            "RIVERFLOW_STANDARD_MODEL is required in production.",
          );
        const result = await provider.generate({
          model,
          prompt: `${request.prompt}\nRestrictions: ${request.restrictions.join("; ")}`,
          candidateCount: 1,
          outputFormat: "png",
          idempotencyKey: request.idempotencyKey,
          metadata: {
            purpose: request.purpose,
            promptVersion: "creative-production-v1",
          },
        });
        const output = result.outputs[0];
        if (!output)
          throw new ProductionImageProviderError(
            "FAILED",
            "Riverflow returned no image.",
          );
        return {
          provider: "riverflow",
          providerModel: result.model,
          imageBuffer: Buffer.from(output.bytes),
          mimeType: output.mimeType,
          width: output.width,
          height: output.height,
          latencyMs: result.durationMs || Date.now() - startedAt,
          metadata: {
            providerRequestId: result.providerRequestId,
            actualCost: result.actualCost,
            ...result.metadata,
          },
        };
      } catch (error) {
        if (error instanceof ProductionImageProviderError) throw error;
        if (error instanceof RiverflowProviderError)
          throw new ProductionImageProviderError(
            error.details.retryable ? "TRANSIENT" : "FAILED",
            error.message,
          );
        throw new ProductionImageProviderError(
          "FAILED",
          error instanceof Error && error.message
            ? `Riverflow generation failed: ${error.message}`
            : "Riverflow generation failed.",
        );
      }
    },
  };
}

function openAiSize(request: ProductionImageRequest) {
  if (request.height > request.width) return "1024x1536" as const;
  if (request.width > request.height) return "1536x1024" as const;
  return "1024x1024" as const;
}

export function createOpenAiProductionAdapter(
  environment: NodeJS.ProcessEnv = process.env,
): ProductionImageProvider {
  return {
    name: "openai",
    async generate(request) {
      if (!environment.OPENAI_API_KEY)
        throw new ProductionImageProviderError(
          "CONFIGURATION",
          "OPENAI_API_KEY is required for the image fallback.",
        );
      const startedAt = Date.now();
      try {
        const response = await new OpenAI({
          apiKey: environment.OPENAI_API_KEY,
        }).images.generate({
          model: environment.OPENAI_IMAGE_MODEL ?? "gpt-image-2",
          prompt: `${request.prompt}\nRestrictions: ${request.restrictions.join("; ")}`,
          size: openAiSize(request),
          quality: "medium",
          output_format: "png",
          n: 1,
        });
        const encoded = response.data?.[0]?.b64_json;
        if (!encoded) throw new Error("Image data missing.");
        const imageBuffer = Buffer.from(encoded, "base64");
        const metadata = await sharp(imageBuffer).metadata();
        return {
          provider: "openai",
          providerModel: environment.OPENAI_IMAGE_MODEL ?? "gpt-image-2",
          imageBuffer,
          mimeType: "image/png",
          width: metadata.width!,
          height: metadata.height!,
          latencyMs: Date.now() - startedAt,
          metadata: {},
        };
      } catch (error) {
        if (error instanceof ProductionImageProviderError) throw error;
        const status = Number((error as { status?: unknown })?.status ?? 0);
        throw new ProductionImageProviderError(
          status === 429 || status >= 500 ? "TRANSIENT" : "FAILED",
          "OpenAI image generation failed.",
        );
      }
    },
  };
}
