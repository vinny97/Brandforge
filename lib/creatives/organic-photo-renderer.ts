import "server-only";

import sharp, { type OverlayOptions } from "sharp";

import { outputDimensions, type OutputFormat } from "@/lib/domain/types";
import type { AssetPolicyRecord } from "@/lib/assets/asset-policy";
import {
  resolveSemanticAssets,
  type SemanticAssetCandidate,
  type SemanticAssetSource,
} from "@/lib/assets/semantic-asset-resolver";

export type OrganicPhotoPresentationStrategy =
  | "PHOTO_ONLY"
  | "MINIMAL_BRANDED_PHOTO";

export type OrganicPhotoRenderInput = {
  presentationStrategy: OrganicPhotoPresentationStrategy;
  assets: AssetPolicyRecord[];
  loadAsset: (assetId: string) => Promise<Uint8Array>;
  outputFormat: Extract<
    OutputFormat,
    "INSTAGRAM_PORTRAIT" | "INSTAGRAM_SQUARE" | "FACEBOOK_LANDSCAPE"
  >;
  relevanceTags?: string[];
  requestedPostType?: string;
  recentAssetIds?: string[];
  brand?: { accentColour?: string; label?: string; logo?: Uint8Array };
};

export type OrganicPhotoRenderResult =
  | {
      rendered: false;
      fallbackReason: "NO_MATCH" | "INVALID_ASSET";
      provenance: {
        presentationStrategy: OrganicPhotoPresentationStrategy;
        selectedAssetId: null;
        fallbackReason: string;
      };
    }
  | {
      rendered: true;
      bytes: Uint8Array;
      mimeType: "image/png";
      width: number;
      height: number;
      provenance: {
        presentationStrategy: OrganicPhotoPresentationStrategy;
        selectedAssetId: string;
        assetSource: SemanticAssetSource;
        resolverScore: number;
        cropMode: "COVER";
        brandingApplied: boolean;
        fallbackReason: null;
      };
    };

function svgOverlay(input: {
  width: number;
  height: number;
  accent: string;
  label?: string;
}) {
  const label = input.label?.replace(/[<>&'"]/g, "").slice(0, 56);
  const labelMarkup = label
    ? `<rect x="28" y="${input.height - 86}" width="${Math.max(120, label.length * 15 + 32)}" height="42" rx="21" fill="#111111" fill-opacity=".68"/><text x="44" y="${input.height - 58}" font-family="Arial, Helvetica, sans-serif" font-size="20" font-weight="600" fill="#FFFFFF">${label}</text>`
    : "";
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${input.width}" height="${input.height}"><rect x="6" y="6" width="${input.width - 12}" height="${input.height - 12}" rx="8" fill="none" stroke="${input.accent}" stroke-width="6" opacity=".72"/>${labelMarkup}</svg>`,
  );
}

function selectedCandidate(
  assets: AssetPolicyRecord[],
  input: OrganicPhotoRenderInput,
) {
  return resolveSemanticAssets({
    assets,
    requiredSlots: ["hero_image"],
    relevanceTags: input.relevanceTags,
    requestedPostType: input.requestedPostType,
    recentAssetIds: input.recentAssetIds,
  }).slots.hero_image.selected;
}

/** A first-class real-photo renderer: no copy overlay and no template chrome. */
export async function renderOrganicPhoto(
  input: OrganicPhotoRenderInput,
): Promise<OrganicPhotoRenderResult> {
  const selected = selectedCandidate(input.assets, input);
  if (!selected)
    return {
      rendered: false,
      fallbackReason: "NO_MATCH",
      provenance: {
        presentationStrategy: input.presentationStrategy,
        selectedAssetId: null,
        fallbackReason: "NO_SUITABLE_REAL_ASSET",
      },
    };
  let source: Uint8Array;
  try {
    source = await input.loadAsset(selected.assetId);
    const metadata = await sharp(source).rotate().metadata();
    if (!metadata.width || !metadata.height)
      throw new Error("Invalid source image.");
  } catch {
    return {
      rendered: false,
      fallbackReason: "INVALID_ASSET",
      provenance: {
        presentationStrategy: input.presentationStrategy,
        selectedAssetId: null,
        fallbackReason: "SELECTED_ASSET_UNREADABLE",
      },
    };
  }
  const dimensions = outputDimensions[input.outputFormat];
  let pipeline = sharp(source)
    .rotate()
    .resize(dimensions.width, dimensions.height, {
      fit: "cover",
      position: "attention",
      withoutEnlargement: false,
    });
  const brandingApplied =
    input.presentationStrategy === "MINIMAL_BRANDED_PHOTO";
  if (brandingApplied) {
    const overlays: OverlayOptions[] = [
      {
        input: svgOverlay({
          width: dimensions.width,
          height: dimensions.height,
          accent: input.brand?.accentColour ?? "#FFFFFF",
          label: input.brand?.label,
        }),
      },
    ];
    if (input.brand?.logo)
      overlays.push({
        input: await sharp(input.brand.logo)
          .resize(72, 72, { fit: "contain" })
          .png()
          .toBuffer(),
        left: dimensions.width - 100,
        top: 28,
      });
    pipeline = pipeline.composite(overlays);
  }
  const bytes = await pipeline.png().toBuffer();
  return {
    rendered: true,
    bytes,
    mimeType: "image/png",
    width: dimensions.width,
    height: dimensions.height,
    provenance: {
      presentationStrategy: input.presentationStrategy,
      selectedAssetId: selected.assetId,
      assetSource: selected.source,
      resolverScore: selected.resolverScore,
      cropMode: "COVER",
      brandingApplied,
      fallbackReason: null,
    },
  };
}

export function organicPhotoCandidateForTest(
  assets: AssetPolicyRecord[],
  input: Pick<
    OrganicPhotoRenderInput,
    "relevanceTags" | "requestedPostType" | "recentAssetIds"
  >,
): SemanticAssetCandidate | null {
  return selectedCandidate(assets, input as OrganicPhotoRenderInput);
}
