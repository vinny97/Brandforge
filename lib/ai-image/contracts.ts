export const AI_IMAGE_REFERENCE_ROLES = [
  "AUTHENTIC_PRODUCT",
  "LOGO",
  "SCREENSHOT",
  "LIFESTYLE_IMAGE",
  "BRAND_REFERENCE",
  "SUPPORTING_IMAGE",
  "STYLE_AND_COMPOSITION_REFERENCE",
  "CUSTOMER_ASSET",
] as const;

export type AiImageReferenceRole = (typeof AI_IMAGE_REFERENCE_ROLES)[number];

export type AiImageReferenceAsset = {
  assetId: string;
  role: AiImageReferenceRole;
  order: number;
};

export type AiImageGenerationRequest = {
  model: string;
  prompt: string;
  candidateCount: number;
  resolution?: string;
  size?: string;
  aspectRatio?: string;
  outputFormat?: "png" | "jpeg" | "webp";
  background?: "auto" | "transparent" | "opaque";
  quality?: "auto" | "low" | "medium" | "high";
  stream?: boolean;
  referenceAssets?: AiImageReferenceAsset[];
  providerOptions?: Record<string, Record<string, unknown>>;
  idempotencyKey: string;
  metadata?: Record<string, unknown>;
};

export type AiImageEnumCapability = {
  type: "enum";
  values: readonly (string | number)[];
};

export type AiImageRangeCapability = {
  type: "range";
  min: number;
  max: number;
};

export type AiImageBooleanCapability = {
  type: "boolean";
};

export type AiImageCapabilityDescriptor =
  | AiImageEnumCapability
  | AiImageRangeCapability
  | AiImageBooleanCapability;

export type AiImageModelCapabilities = {
  model: string;
  resolution?: AiImageCapabilityDescriptor;
  size?: AiImageCapabilityDescriptor;
  aspectRatio?: AiImageCapabilityDescriptor;
  outputFormat?: AiImageCapabilityDescriptor;
  candidateCount?: AiImageCapabilityDescriptor;
  referenceCount?: AiImageCapabilityDescriptor;
  background?: AiImageCapabilityDescriptor;
  quality?: AiImageCapabilityDescriptor;
  streaming?: AiImageCapabilityDescriptor;
  providerOptions: Record<string, readonly string[]>;
  source: "RUNTIME_ENDPOINT";
};

export type AiImagePricingSource =
  | "RUNTIME_ENDPOINT"
  | "PROVIDER_USAGE"
  | "STATIC_DISPLAY_ESTIMATE"
  | "UNAVAILABLE";

export type AiImagePricingLine = {
  billable: string;
  unit: string;
  amount: number;
  currency: string;
  variant?: string;
};

export type AiImageCost = {
  kind: "ESTIMATE" | "ACTUAL";
  amount: number | null;
  currency: string;
  pricingSource: AiImagePricingSource;
  pricingLines: AiImagePricingLine[];
  isFinal: boolean;
  model: string;
  resolution?: string;
  outputCount: number;
};

export type AiImageCostEstimate = AiImageCost & {
  kind: "ESTIMATE";
  isFinal: false;
};

export type AiImageActualCost = AiImageCost & {
  kind: "ACTUAL";
  isFinal: true;
};

export type AiImageGenerationOutput = {
  bytes: Uint8Array;
  mimeType: "image/png" | "image/jpeg" | "image/webp";
  width: number;
  height: number;
  checksumSha256: string;
};

export type AiImageGenerationResult = {
  provider: string;
  model: string;
  providerRequestId?: string;
  outputs: AiImageGenerationOutput[];
  actualCost?: AiImageActualCost;
  durationMs: number;
  metadata?: Record<string, unknown>;
};

export interface AiImageProvider {
  getCapabilities(model: string): Promise<AiImageModelCapabilities>;
  estimateCost(request: AiImageGenerationRequest): Promise<AiImageCostEstimate>;
  generate(request: AiImageGenerationRequest): Promise<AiImageGenerationResult>;
}
