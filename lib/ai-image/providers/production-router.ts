import type {
  ProductionImageProvider,
  ProductionImageRequest,
  ProductionImageResult,
} from "./production-types";
import { ProductionImageProviderError } from "./production-types";

export function validateProductionImageProviderConfig(input: {
  primary: string;
  fallback?: string;
  riverflowModel?: string;
  openRouterApiKey?: string;
  openAiApiKey?: string;
}) {
  if (
    input.primary === "riverflow" &&
    (!input.riverflowModel || !input.openRouterApiKey)
  )
    throw new ProductionImageProviderError(
      "CONFIGURATION",
      "Riverflow production requires an explicit model ID and OpenRouter API key.",
    );
  if (input.primary === "openai" && !input.openAiApiKey)
    throw new ProductionImageProviderError(
      "CONFIGURATION",
      "OpenAI production requires an API key.",
    );
  if (input.fallback === input.primary)
    throw new ProductionImageProviderError(
      "CONFIGURATION",
      "The fallback provider must differ from the primary provider.",
    );
}

export async function generateProductionImage(input: {
  request: ProductionImageRequest;
  primary: ProductionImageProvider;
  fallback?: ProductionImageProvider;
}): Promise<ProductionImageResult> {
  try {
    return await input.primary.generate(input.request);
  } catch (error) {
    if (
      !(error instanceof ProductionImageProviderError) ||
      !["TRANSIENT", "FAILED"].includes(error.code) ||
      !input.fallback ||
      input.fallback.name === input.primary.name
    )
      throw error;
    return input.fallback.generate({
      ...input.request,
      idempotencyKey: `${input.request.idempotencyKey}:fallback:${input.fallback.name}`,
    });
  }
}
