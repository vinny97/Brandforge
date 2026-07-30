import { z } from "zod";

export const maskedEditSafetyOutcomes = [
  "ALLOWED",
  "REQUIRES_REVIEW",
  "BLOCKED_BUSINESS_EVIDENCE",
] as const;

export type MaskedEditCapabilities = {
  provider: string;
  supportsMask: boolean;
  maskFormat: "PNG_ALPHA" | "PNG_LUMINANCE" | null;
  sourceFormats: Array<"image/png" | "image/jpeg" | "image/webp">;
  outputFormats: Array<"image/png" | "image/jpeg">;
  maximumDimensions: { width: number; height: number };
  preservesDimensions: boolean;
  supportsHighFidelity: boolean;
  supportsTransparentMask: boolean;
  providerModelAllowlist: string[];
  approvedForCustomerUse: boolean;
};

export type MaskedImageEditEstimateRequest = {
  workspaceId: string;
  width: number;
  height: number;
  modelAlias: string;
};

export type MaskedImageEditEstimate = {
  credits: number;
  currency: "CREDITS";
  requiresConfirmation: boolean;
  provider: string;
  modelAlias: string;
};

export type MaskedImageEditRequest = {
  source: Uint8Array;
  sourceMimeType: "image/png" | "image/jpeg" | "image/webp";
  mask: Uint8Array;
  instruction: string;
  width: number;
  height: number;
  modelAlias: string;
  idempotencyKey: string;
  highFidelity: boolean;
};

export type MaskedImageEditResult = {
  bytes: Uint8Array;
  mimeType: "image/png" | "image/jpeg";
  width: number;
  height: number;
  provider: string;
  model: string;
  providerRequestId?: string;
  estimatedCost?: number;
};

export interface MaskedImageEditProvider {
  getCapabilities(): Promise<MaskedEditCapabilities>;
  estimate(
    request: MaskedImageEditEstimateRequest,
  ): Promise<MaskedImageEditEstimate>;
  edit(request: MaskedImageEditRequest): Promise<MaskedImageEditResult>;
}

export const localizedImageEditRequestSchema = z
  .object({
    projectId: z.string().uuid(),
    documentId: z.string().uuid(),
    expectedRevision: z.number().int().nonnegative(),
    layerId: z.string().min(8).max(180),
    instruction: z.string().trim().min(3).max(500),
    sourceAssetId: z.string().uuid(),
    modelAlias: z.literal("localized-openai-gpt-image-1"),
    highFidelity: z.boolean().default(true),
  })
  .strict();

export type LocalizedImageEditSafety = {
  outcome: (typeof maskedEditSafetyOutcomes)[number];
  code:
    | "LOCALIZED_EDIT_SAFE"
    | "LOCALIZED_EDIT_REVIEW_REQUIRED"
    | "LOCALIZED_EDIT_BUSINESS_EVIDENCE_BLOCKED";
  message: string;
};
