import "server-only";
import { generateGpuMedia } from "@/lib/gpu/service";
import type { ProductionImageProvider } from "./production-types";
export function createModalProductionAdapter(): ProductionImageProvider {
  return {
    name: "modal",
    async generate(request) {
      const aspectRatio =
        request.width === request.height
          ? "1:1"
          : request.width > request.height
            ? "16:9"
            : request.height / request.width > 1.6
              ? "9:16"
              : "4:5";
      const result = await generateGpuMedia({
        workspaceId: request.workspaceId,
        brandId: request.brandId,
        userId: request.userId,
        modelKey: "qwen-image-modal",
        prompt: [request.prompt, ...request.restrictions].join(" "),
        aspectRatio,
        idempotencyKey: request.idempotencyKey,
        includeBrandContext: false,
      });
      return {
        provider: "modal",
        providerModel: result.model,
        imageBuffer: result.bytes,
        mimeType: result.mimeType,
        width: result.width!,
        height: result.height!,
        latencyMs: result.latencyMs,
        metadata: { gpuAssetId: result.assetId },
      };
    },
  };
}
