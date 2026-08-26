import type { SemanticAssetSource } from "@/lib/assets/semantic-asset-resolver";
import type { CreativeContext } from "@/lib/templates/contract";
import type { CreativePresentationStrategy } from "@/lib/templates/presentation-strategy";

export type CreativeProvenance = {
  presentationStrategy: CreativePresentationStrategy;
  creativeContext?: CreativeContext;
  assetSource?: SemanticAssetSource;
  assetIds?: string[];
  templateProvider?: "INTERNAL" | "RENDRKIT" | "IMEJIS";
  templateId?: string;
  resolverScore?: number;
  aiUsed: boolean;
  aiProvider?: string;
  aiModel?: string;
  aiAttemptCount?: number;
  aiEstimatedCost?: number;
  aiQualityTier?: "FAST" | "STANDARD" | "PREMIUM";
  referenceIds?: string[];
  referenceSource?: string;
  fallbackReason?: string;
  brandingApplied?: boolean;
  cropMode?: string;
};

export function createCreativeProvenance(
  input: CreativeProvenance,
): CreativeProvenance {
  return {
    ...input,
    ...(input.assetIds?.length
      ? { assetIds: [...new Set(input.assetIds)] }
      : {}),
    ...(input.referenceIds?.length
      ? { referenceIds: [...new Set(input.referenceIds)] }
      : {}),
  };
}

/** Adapter for the first-class organic routes; generation can persist it intact. */
export function provenanceFromOrganicPhoto(result: {
  provenance:
    | {
        presentationStrategy: "PHOTO_ONLY" | "MINIMAL_BRANDED_PHOTO";
        selectedAssetId: string;
        assetSource: SemanticAssetSource;
        resolverScore: number;
        cropMode: "COVER";
        brandingApplied: boolean;
        fallbackReason: null;
      }
    | {
        presentationStrategy: "PHOTO_ONLY" | "MINIMAL_BRANDED_PHOTO";
        selectedAssetId: null;
        fallbackReason: string;
      };
}): CreativeProvenance {
  const value = result.provenance;
  return createCreativeProvenance({
    presentationStrategy: value.presentationStrategy,
    aiUsed: false,
    ...(value.selectedAssetId ? { assetIds: [value.selectedAssetId] } : {}),
    ...("assetSource" in value ? { assetSource: value.assetSource } : {}),
    ...("resolverScore" in value ? { resolverScore: value.resolverScore } : {}),
    ...("cropMode" in value ? { cropMode: value.cropMode } : {}),
    ...("brandingApplied" in value
      ? { brandingApplied: value.brandingApplied }
      : {}),
    ...(value.fallbackReason ? { fallbackReason: value.fallbackReason } : {}),
  });
}

/** Backwards-compatible reader for metadata written by new and old versions. */
export function readCreativeProvenance(
  value: unknown,
): CreativeProvenance | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  const provenance =
    record.provenance ??
    (record.renderRecipe && typeof record.renderRecipe === "object"
      ? (record.renderRecipe as Record<string, unknown>).provenance
      : null);
  if (!provenance || typeof provenance !== "object") return null;
  const candidate = provenance as Record<string, unknown>;
  return typeof candidate.presentationStrategy === "string" &&
    typeof candidate.aiUsed === "boolean"
    ? (candidate as unknown as CreativeProvenance)
    : null;
}
