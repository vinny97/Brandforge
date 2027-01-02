import "server-only";

import { runNative } from "./comfy-native";
import sharp from "sharp";
import {
  ProductionImageProviderError,
  type ProductionImageProvider,
} from "./production-types";

/**
 * BrandForge-facing adapter for a ComfyUI deployment gateway. The gateway
 * maps this stable request to a saved ComfyUI API workflow and returns either
 * base64 image data or a URL to the completed image.
 */
export function createComfyUiProductionAdapter(
  environment: NodeJS.ProcessEnv = process.env,
): ProductionImageProvider {
  return {
    name: "comfyui",
    async generate(request) {
      const endpoint = environment.COMFYUI_API_URL?.trim();
      if (!endpoint)
        throw new ProductionImageProviderError(
          "CONFIGURATION",
          "COMFYUI_API_URL is required when ComfyUI is selected.",
        );
      const startedAt = Date.now();
      try {
        if (environment.COMFYUI_API_WORKFLOW) {
          const { bytes, id } = await runNative(endpoint, environment, request);
          const { data, info } = await sharp(bytes)
            .png()
            .toBuffer({ resolveWithObject: true });
          return {
            provider: "comfyui",
            providerModel: environment.COMFYUI_WORKFLOW_ID || "native",
            imageBuffer: data,
            mimeType: "image/png",
            width: info.width,
            height: info.height,
            latencyMs: Date.now() - startedAt,
            metadata: { jobId: id },
          };
        }
        const response = await fetch(
          `${endpoint.replace(/\/$/, "")}/brandforge/generate`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...(environment.COMFYUI_API_TOKEN
                ? { Authorization: `Bearer ${environment.COMFYUI_API_TOKEN}` }
                : {}),
            },
            body: JSON.stringify({
              workflowId: environment.COMFYUI_WORKFLOW_ID,
              request: {
                prompt: request.prompt,
                restrictions: request.restrictions,
                width: request.width,
                height: request.height,
                aspectRatio: request.aspectRatio,
                purpose: request.purpose,
                idempotencyKey: request.idempotencyKey,
              },
            }),
            signal: AbortSignal.timeout(300_000),
          },
        );
        if (!response.ok) {
          const transient = response.status === 429 || response.status >= 500;
          throw new ProductionImageProviderError(
            transient ? "TRANSIENT" : "FAILED",
            `ComfyUI gateway returned HTTP ${response.status}.`,
          );
        }
        const payload = (await response.json()) as {
          imageBase64?: string;
          imageUrl?: string;
          mimeType?: string;
          model?: string;
          jobId?: string;
        };
        let bytes: Buffer;
        if (payload.imageBase64) {
          bytes = Buffer.from(
            payload.imageBase64.replace(/^data:[^,]+,/, ""),
            "base64",
          );
        } else if (payload.imageUrl) {
          const imageResponse = await fetch(payload.imageUrl, {
            signal: AbortSignal.timeout(60_000),
          });
          if (!imageResponse.ok)
            throw new ProductionImageProviderError(
              "TRANSIENT",
              "Could not download the ComfyUI result.",
            );
          bytes = Buffer.from(await imageResponse.arrayBuffer());
        } else {
          throw new ProductionImageProviderError(
            "FAILED",
            "ComfyUI returned no image output.",
          );
        }
        const metadata = await sharp(bytes).metadata();
        if (!metadata.width || !metadata.height)
          throw new ProductionImageProviderError(
            "FAILED",
            "ComfyUI returned an unreadable image.",
          );
        return {
          provider: "comfyui",
          providerModel: payload.model ?? "workflow-defined",
          imageBuffer: bytes,
          mimeType: payload.mimeType ?? "image/png",
          width: metadata.width,
          height: metadata.height,
          latencyMs: Date.now() - startedAt,
          metadata: {
            jobId: payload.jobId,
            workflowId: environment.COMFYUI_WORKFLOW_ID,
          },
        };
      } catch (error) {
        if (error instanceof ProductionImageProviderError) throw error;
        throw new ProductionImageProviderError(
          "TRANSIENT",
          error instanceof Error && error.name === "TimeoutError"
            ? "ComfyUI generation timed out."
            : "ComfyUI generation could not reach the configured gateway.",
        );
      }
    },
  };
}
