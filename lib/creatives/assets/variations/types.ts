import { z } from "zod";

export const assetVariationTypes = [
  "crop",
  "zoom",
  "background_blur",
  "browser_frame",
  "device_frame",
  "annotation",
  "branded_backdrop",
  "collage",
  "split_comparison",
  "detail_focus",
] as const;

export type AssetVariationType = (typeof assetVariationTypes)[number];

export const normalizedCropSchema = z
  .object({
    x: z.number().min(0).max(1),
    y: z.number().min(0).max(1),
    width: z.number().positive().max(1),
    height: z.number().positive().max(1),
  })
  .refine((crop) => crop.x + crop.width <= 1 && crop.y + crop.height <= 1, {
    message: "Crop coordinates must remain inside the source image.",
  });

export type NormalizedCrop = z.infer<typeof normalizedCropSchema>;

export type AssetVariationParameters = {
  outputWidth?: number;
  outputHeight?: number;
  background?: string;
  accentColour?: string;
  gap?: number;
  annotations?: Array<{
    type: "highlight" | "arrow" | "label" | "zoom" | "blur_surrounding";
    x: number;
    y: number;
    width?: number;
    height?: number;
    label?: string;
  }>;
};

export type AssetVariationProvenance = {
  originalAssetId: string;
  originalAssetIds: string[];
  transformationType: AssetVariationType;
  transformationParameters: AssetVariationParameters;
  cropCoordinates: NormalizedCrop | null;
  createdAssetId: string;
  generatedAt: string;
};
