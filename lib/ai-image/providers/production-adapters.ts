import { createModalProductionAdapter } from "./modal-adapter";
import "server-only";

import OpenAI from "openai";
import sharp from "sharp";

import { generateGeminiImage } from "@/lib/ai/gemini-client";
import { RiverflowProviderError } from "../errors";
import { createRiverflowOpenRouterProvider } from "./riverflow-openrouter-provider";
import { createComfyUiProductionAdapter } from "./comfyui-adapter";
import {
  ProductionImageProviderError,
  type ImageGenerationProviderName,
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
        const message =
          error instanceof Error ? error.message.toLowerCase() : "";
        const exhausted =
          message.includes("insufficient") ||
          message.includes("quota") ||
          message.includes("billing") ||
          message.includes("credit");
        throw new ProductionImageProviderError(
          status === 429 || status >= 500 || exhausted ? "TRANSIENT" : "FAILED",
          exhausted
            ? "OpenAI image generation is out of credits."
            : "OpenAI image generation failed.",
        );
      }
    },
  };
}

function isGoogleImageConfigured(environment: NodeJS.ProcessEnv) {
  const googleKey = environment.GOOGLE_API_KEY?.trim();
  const project = environment.GOOGLE_CLOUD_PROJECT?.trim();
  const studioKey = environment.GEMINI_API_KEY?.trim();
  return Boolean((googleKey && project) || studioKey);
}

export function createGeminiProductionAdapter(
  environment: NodeJS.ProcessEnv = process.env,
): ProductionImageProvider {
  return {
    name: "gemini",
    async generate(request) {
      if (!isGoogleImageConfigured(environment))
        throw new ProductionImageProviderError(
          "CONFIGURATION",
          "GOOGLE_API_KEY + GOOGLE_CLOUD_PROJECT (or GEMINI_API_KEY) is required for Google image generation.",
        );
      const startedAt = Date.now();
      const model =
        environment.GEMINI_IMAGE_MODEL?.trim() || "gemini-3.1-flash-image";
      try {
        // generateGeminiImage uses Vertex when GOOGLE_API_KEY + project are set.
        const result = await generateGeminiImage({
          prompt: `${request.prompt}\nRestrictions: ${request.restrictions.join("; ")}`,
          apiKey:
            environment.GOOGLE_API_KEY?.trim() ||
            environment.GEMINI_API_KEY?.trim(),
          model,
        });
        const imageBuffer = await sharp(result.bytes).png().toBuffer();
        const metadata = await sharp(imageBuffer).metadata();
        if (!metadata.width || !metadata.height)
          throw new Error("Generated image dimensions were missing.");
        return {
          provider: "gemini",
          providerModel: result.model,
          imageBuffer,
          mimeType: "image/png",
          width: metadata.width,
          height: metadata.height,
          latencyMs: Date.now() - startedAt,
          metadata: {
            via: environment.GOOGLE_CLOUD_PROJECT
              ? "google_vertex"
              : "ai_studio",
          },
        };
      } catch (error) {
        if (error instanceof ProductionImageProviderError) throw error;
        const message =
          error instanceof Error ? error.message.toLowerCase() : "";
        const transient =
          message.includes("quota") ||
          message.includes("rate") ||
          message.includes("429") ||
          message.includes("503") ||
          message.includes("timeout") ||
          message.includes("temporar");
        throw new ProductionImageProviderError(
          transient ? "TRANSIENT" : "FAILED",
          error instanceof Error && error.message
            ? `Google image generation failed: ${error.message}`
            : "Google image generation failed.",
        );
      }
    },
  };
}

export function createProductionImageAdapter(
  name: ImageGenerationProviderName,
  environment: NodeJS.ProcessEnv = process.env,
): ProductionImageProvider {
  if (name === "modal") return createModalProductionAdapter();
  if (name === "comfyui") return createComfyUiProductionAdapter(environment);
  if (name === "openai") return createOpenAiProductionAdapter(environment);
  if (name === "gemini") return createGeminiProductionAdapter(environment);
  return createRiverflowProductionAdapter(environment);
}

/**
 * Image chain (auto) — OpenRouter Riverflow primary; Vertex/Google not first:
 * 1. OpenRouter Riverflow (`OPENROUTER_API_KEY` + `RIVERFLOW_STANDARD_MODEL`)
 * 2. Google Vertex / Studio image (`GOOGLE_API_KEY` + project, or `GEMINI_API_KEY`)
 * 3. OpenAI (optional last resort)
 *
 * Set IMAGE_PROVIDER=comfyui to make the configured ComfyUI workflow gateway
 * the primary provider, with any other configured providers retained as fallbacks.
 */
export function resolveProductionImageProviderChain(input: {
  primary?: string | null;
  fallback?: string | null;
  environment?: NodeJS.ProcessEnv;
}): ProductionImageProvider[] {
  const environment = input.environment ?? process.env;
  const googleReady = isGoogleImageConfigured(environment);
  const openRouterReady = Boolean(
    environment.OPENROUTER_API_KEY?.trim() &&
      environment.RIVERFLOW_STANDARD_MODEL,
  );
  const configuredImageProvider = normaliseProviderName(
    environment.IMAGE_PROVIDER,
  );

  if (configuredImageProvider==="comfyui" && environment.COMFYUI_LOCAL_ONLY==="true")
    return [createComfyUiProductionAdapter(environment)]
  // Explicit overrides still win for the first hop(s); auto fill rest as
  // riverflow → gemini → openai without promoting Vertex/Google to primary.
  let preferred: ImageGenerationProviderName[];
  if (input.primary || input.fallback || configuredImageProvider) {
    const preferredPrimary =
      normaliseProviderName(input.primary) ??
      configuredImageProvider ??
      (openRouterReady ? "riverflow" : googleReady ? "gemini" : "openai");
    const preferredFallback = normaliseProviderName(input.fallback);
    preferred = [preferredPrimary];
    if (preferredFallback && preferredFallback !== preferredPrimary)
      preferred.push(preferredFallback);
    for (const name of ["riverflow", "gemini", "openai"] as const) {
      if (!preferred.includes(name) && isImageProviderConfigured(name, environment))
        preferred.push(name);
    }
  } else {
    preferred = [];
    if (openRouterReady) preferred.push("riverflow");
    if (googleReady) preferred.push("gemini");
    if (environment.OPENAI_API_KEY?.trim()) preferred.push("openai");
  }

  const configured = preferred.filter((name) =>
    isImageProviderConfigured(name, environment),
  );
  const names = configured.length
    ? configured
    : (["riverflow", "gemini", "openai"] as const).filter((name) =>
        isImageProviderConfigured(name, environment),
      );

  return names.map((name) => createProductionImageAdapter(name, environment));
}

function isImageProviderConfigured(
  name: ImageGenerationProviderName,
  environment: NodeJS.ProcessEnv,
) {
  if (name === "modal") return environment.MODAL_ENABLED === "true" && Boolean(environment.MODAL_QWEN_IMAGE_URL && environment.MODAL_PROXY_TOKEN_ID && environment.MODAL_PROXY_TOKEN_SECRET);
  if (name === "comfyui") return Boolean(environment.COMFYUI_API_URL?.trim());
  if (name === "riverflow")
    return Boolean(
      environment.OPENROUTER_API_KEY && environment.RIVERFLOW_STANDARD_MODEL,
    );
  if (name === "openai") return Boolean(environment.OPENAI_API_KEY);
  if (name === "gemini") return isGoogleImageConfigured(environment);
  return false;
}

function normaliseProviderName(
  value?: string | null,
): ImageGenerationProviderName | undefined {
  if (value === "modal") return "modal";
  if (value === "comfyui") return "comfyui";
  if (value === "openai" || value === "riverflow" || value === "gemini")
    return value;
  return undefined;
}
