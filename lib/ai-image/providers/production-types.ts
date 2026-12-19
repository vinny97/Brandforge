export const IMAGE_GENERATION_PROVIDERS = [
  "riverflow",
  "openai",
  "gemini",
  "comfyui",
  "modal",
] as const;
export type ImageGenerationProviderName =
  (typeof IMAGE_GENERATION_PROVIDERS)[number];
export type ProductionImageRequest = {
  userId?: string;
  workspaceId: string;
  brandId: string;
  prompt: string;
  restrictions: string[];
  width: number;
  height: number;
  aspectRatio: string;
  purpose:
    | "supporting_scene"
    | "conceptual_metaphor"
    | "background"
    | "illustration"
    | "decorative_elements";
  idempotencyKey: string;
};
export type ProductionImageResult = {
  provider: ImageGenerationProviderName;
  providerModel: string;
  imageBuffer: Buffer;
  mimeType: string;
  width: number;
  height: number;
  latencyMs: number;
  metadata: Record<string, unknown>;
};
export interface ProductionImageProvider {
  name: ImageGenerationProviderName;
  generate(request: ProductionImageRequest): Promise<ProductionImageResult>;
}
export class ProductionImageProviderError extends Error {
  constructor(
    readonly code:
      | "CONFIGURATION"
      | "POLICY"
      | "INVALID_REQUEST"
      | "TRANSIENT"
      | "FAILED",
    message: string,
  ) {
    super(message);
  }
}
