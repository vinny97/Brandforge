import "server-only";

import { getServerEnvironment } from "@/lib/config/env";
import { AiMediaProviderError } from "../errors";
import { fetchJsonWithTimeout, type FetchLike } from "../http";
import { IMAGE_EDIT_MODELS } from "../models";
import type {
  ImageEditAdapter,
  ImageEditModelKey,
  ImageEditProviderRequest,
  ImageEditProviderResult,
} from "../types";

type GoogleNanoBananaConfig = {
  apiKey?: string;
  modelId?: string;
  baseUrl?: string;
  timeoutMs?: number;
  fetchImpl?: FetchLike;
};

type GeminiImageEditResponse = {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        text?: string;
        inlineData?: { mimeType?: string; data?: string };
        inline_data?: { mime_type?: string; data?: string };
      }>;
    };
  }>;
  usageMetadata?: {
    totalTokenCount?: number;
  };
};

/**
 * Nano Banana image editing adapter via Google Gemini API.
 */
export class GoogleNanoBananaEditAdapter implements ImageEditAdapter {
  readonly provider = "google" as const;
  private readonly config: GoogleNanoBananaConfig;

  constructor(config: GoogleNanoBananaConfig = {}) {
    this.config = config;
  }

  private getApiKey() {
    if (this.config.apiKey) return this.config.apiKey;
    const env = getServerEnvironment();
    return env.GEMINI_API_KEY ?? env.GOOGLE_API_KEY;
  }

  private getBaseUrl() {
    return (
      this.config.baseUrl ?? "https://generativelanguage.googleapis.com/v1beta"
    ).replace(/\/+$/, "");
  }

  private getTimeoutMs() {
    return (
      this.config.timeoutMs ?? getServerEnvironment().AI_MEDIA_REQUEST_TIMEOUT_MS
    );
  }

  isConfigured(): boolean {
    return Boolean(this.getApiKey());
  }

  supportsModel(modelKey: ImageEditModelKey): boolean {
    return modelKey === "nano-banana";
  }

  resolveProviderModelId(modelKey: ImageEditModelKey): string {
    if (modelKey === "nano-banana") {
      return (
        this.config.modelId ?? getServerEnvironment().GOOGLE_NANO_BANANA_MODEL
      );
    }
    throw new AiMediaProviderError({
      code: "UNSUPPORTED_CAPABILITY",
      provider: this.provider,
      message: `Google Nano Banana adapter does not support model ${modelKey}.`,
      retryable: false,
      fallbackEligible: true,
    });
  }

  async edit(
    request: ImageEditProviderRequest,
  ): Promise<ImageEditProviderResult> {
    const apiKey = this.getApiKey();
    if (!apiKey) {
      throw new AiMediaProviderError({
        code: "CONFIGURATION",
        provider: this.provider,
        message: "GOOGLE_API_KEY or GEMINI_API_KEY is not configured.",
        retryable: false,
        fallbackEligible: true,
      });
    }

    const startedAt = Date.now();
    const promptText = request.preserveTextAndLogos
      ? `Edit this image according to the instruction below. Preserve all existing text, logos, and brand marks intact.\n\nInstruction: ${request.instruction}`
      : `Edit this image according to the instruction below.\n\nInstruction: ${request.instruction}`;

    const url = `${this.getBaseUrl()}/models/${encodeURIComponent(request.providerModelId)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const { data, headers } =
      await fetchJsonWithTimeout<GeminiImageEditResponse>({
        provider: this.provider,
        url,
        timeoutMs: this.getTimeoutMs(),
        fetchImpl: this.config.fetchImpl,
        init: {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [
              {
                role: "user",
                parts: [
                  { text: promptText },
                  {
                    inlineData: {
                      mimeType: request.sourceMimeType,
                      data: request.sourceImageBuffer.toString("base64"),
                    },
                  },
                ],
              },
            ],
            generationConfig: {
              responseModalities: ["TEXT", "IMAGE"],
            },
          }),
        },
      });

    const parts = data.candidates?.[0]?.content?.parts ?? [];
    const imagePart = parts.find(
      (part) => part.inlineData?.data || part.inline_data?.data,
    );
    const b64 = imagePart?.inlineData?.data ?? imagePart?.inline_data?.data;
    const mimeType =
      imagePart?.inlineData?.mimeType ??
      imagePart?.inline_data?.mime_type ??
      "image/png";

    if (!b64) {
      throw new AiMediaProviderError({
        code: "FAILED",
        provider: this.provider,
        message: "Google Gemini Nano Banana did not return an edited image.",
        providerRequestId: headers.get("x-request-id") ?? undefined,
        retryable: false,
        fallbackEligible: true,
      });
    }

    return {
      provider: this.provider,
      modelKey: request.modelKey,
      providerModelId: request.providerModelId,
      imageBuffer: Buffer.from(b64, "base64"),
      mimeType,
      width: request.width,
      height: request.height,
      providerRequestId: headers.get("x-request-id") ?? undefined,
      actualCostUsd: IMAGE_EDIT_MODELS[request.modelKey].estimatedCostUsd,
      costIsFinal: false,
      latencyMs: Date.now() - startedAt,
      metadata: {
        taskType: request.taskType,
        totalTokenCount: data.usageMetadata?.totalTokenCount,
      },
    };
  }
}
