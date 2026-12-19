import type {
  ProductionImageProvider,
  ProductionImageRequest,
  ProductionImageResult,
} from "./production-types";
import { ProductionImageProviderError } from "./production-types";

export function validateProductionImageProviderConfig(input: {
  primary: string;
  fallback?: string;
  providers?: string[];
  riverflowModel?: string;
  openRouterApiKey?: string;
  openAiApiKey?: string;
  geminiApiKey?: string;
  comfyUiApiUrl?: string;
}) {
  const chain = input.providers?.length
    ? input.providers
    : [input.primary, input.fallback].filter(Boolean);
  if (
    chain.includes("riverflow") &&
    (!input.riverflowModel || !input.openRouterApiKey)
  )
    throw new ProductionImageProviderError(
      "CONFIGURATION",
      "Riverflow production requires an explicit model ID and OpenRouter API key.",
    );
  if (chain.includes("openai") && !input.openAiApiKey)
    throw new ProductionImageProviderError(
      "CONFIGURATION",
      "OpenAI production requires an API key.",
    );
  if (chain.includes("gemini") && !input.geminiApiKey)
    throw new ProductionImageProviderError(
      "CONFIGURATION",
      "Google image production requires GOOGLE_API_KEY (Vertex) or GEMINI_API_KEY.",
    );
  if (chain.includes("comfyui") && !input.comfyUiApiUrl)
    throw new ProductionImageProviderError(
      "CONFIGURATION",
      "COMFYUI_API_URL is required for ComfyUI production.",
    );
  if (input.fallback && input.fallback === input.primary)
    throw new ProductionImageProviderError(
      "CONFIGURATION",
      "The fallback provider must differ from the primary provider.",
    );
}

export async function generateProductionImage(input: {
  request: ProductionImageRequest;
  primary: ProductionImageProvider;
  fallback?: ProductionImageProvider;
  /** Ordered chain after primary (preferred over single fallback). */
  fallbacks?: ProductionImageProvider[];
}): Promise<ProductionImageResult> {
  const chain = [
    input.primary,
    ...(input.fallbacks?.length
      ? input.fallbacks
      : input.fallback
        ? [input.fallback]
        : []),
  ].filter(
    (provider, index, list) =>
      list.findIndex((item) => item.name === provider.name) === index,
  );

  let lastError: unknown;
  const attempted: string[] = [];
  for (let index = 0; index < chain.length; index += 1) {
    const provider = chain[index]!;
    attempted.push(provider.name);
    try {
      const result = await provider.generate({
        ...input.request,
        idempotencyKey:
          index === 0
            ? input.request.idempotencyKey
            : `${input.request.idempotencyKey}:fallback:${provider.name}`,
      });
      return {
        ...result,
        metadata: {
          ...result.metadata,
          requestedProvider: input.primary.name,
          providerAttempted: attempted,
          providerUsed: provider.name,
          fallbackUsed: index > 0,
          fallbackReason:
            index > 0
              ? lastError instanceof Error
                ? lastError.message
                : "Previous provider failed"
              : null,
        },
      };
    } catch (error) {
      lastError = error;
      const canFallback =
        error instanceof ProductionImageProviderError &&
        ["TRANSIENT", "FAILED"].includes(error.code) &&
        index < chain.length - 1;
      if (!canFallback) throw error;
      console.error("Production image provider failed; trying next", {
        provider: provider.name,
        code: error.code,
        message: error.message,
        next: chain[index + 1]?.name,
      });
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new ProductionImageProviderError(
        "FAILED",
        "All production image providers failed.",
      );
}
