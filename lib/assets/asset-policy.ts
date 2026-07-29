export const ASSET_SELECTION_REASON_CODES = [
  "NO_APPROVED_ASSETS",
  "ASSET_PENDING_APPROVAL",
  "ASSET_DO_NOT_USE",
  "ASSET_TOO_SMALL",
  "ASSET_UNSUPPORTED_FORMAT",
  "ASSET_WRONG_ASPECT_RATIO",
  "ASSET_NEEDS_REVIEW",
  "ASSET_CROSS_TENANT",
  "ASSET_DUPLICATE",
  "ASSET_UNSUITABLE",
] as const;
export type AssetSelectionReasonCode =
  (typeof ASSET_SELECTION_REASON_CODES)[number];

export const ASSET_SOURCE_TYPES = [
  "CUSTOMER_UPLOAD",
  "WEBSITE",
  "BRAND_LIBRARY",
  "PRODUCT",
  "SCREENSHOT",
  "AI_GENERATED",
  "STOCK",
] as const;
export type AssetSourceType = (typeof ASSET_SOURCE_TYPES)[number];

export type AssetApprovalStatus =
  | "PENDING"
  | "APPROVED"
  | "REJECTED"
  | "ARCHIVED";
export type AssetEligibilityStatus =
  | "READY_TO_USE"
  | "NEEDS_REVIEW"
  | "UNSUITABLE";

export type AssetPolicyRecord = {
  id: string;
  workspace_id: string;
  brand_id: string | null;
  source: string;
  type: string;
  mime_type: string;
  width: number | null;
  height: number | null;
  approval_status: AssetApprovalStatus;
  eligibility_status: AssetEligibilityStatus;
  is_preferred: boolean;
  do_not_use: boolean;
  subject_tags?: string[] | null;
  source_fingerprint?: string | null;
  created_at?: string;
};

export function sourceTypeForAsset(asset: Pick<AssetPolicyRecord, "source" | "type">): AssetSourceType {
  if (asset.source === "UPLOAD") return "CUSTOMER_UPLOAD";
  if (asset.source === "WEBSITE_IMPORT") return "WEBSITE";
  if (asset.source === "AI_GENERATED") return "AI_GENERATED";
  if (asset.type === "PRODUCT_IMAGE") return "PRODUCT";
  if (asset.type === "SCREENSHOT") return "SCREENSHOT";
  return "BRAND_LIBRARY";
}

export function aspectRatio(asset: Pick<AssetPolicyRecord, "width" | "height">) {
  if (!asset.width || !asset.height || asset.width <= 0 || asset.height <= 0)
    return null;
  return asset.width / asset.height;
}

export function tenantReasonForAsset(
  asset: Pick<AssetPolicyRecord, "workspace_id" | "brand_id">,
  workspaceId: string,
  brandId: string,
): AssetSelectionReasonCode | null {
  return asset.workspace_id === workspaceId && asset.brand_id === brandId
    ? null
    : "ASSET_CROSS_TENANT";
}

export function matchesPreferredAspectRatio(
  asset: Pick<AssetPolicyRecord, "width" | "height">,
  preferredAspectRatios: string[],
) {
  if (!preferredAspectRatios.length) return true;
  const ratio = aspectRatio(asset);
  if (!ratio) return false;
  return preferredAspectRatios.some((value) => {
    const [width, height] = value.split(":").map(Number);
    if (!width || !height) return false;
    return Math.abs(ratio - width / height) <= 0.12;
  });
}

export function policyReasonForAsset(
  asset: AssetPolicyRecord,
  input: {
    minimumWidth: number;
    minimumHeight: number;
    preferredAspectRatios: string[];
    allowedSourceTypes: AssetSourceType[];
    requiredTags?: string[];
  },
): AssetSelectionReasonCode | null {
  if (asset.do_not_use) return "ASSET_DO_NOT_USE";
  if (asset.approval_status === "PENDING") return "ASSET_PENDING_APPROVAL";
  if (asset.approval_status !== "APPROVED") return "NO_APPROVED_ASSETS";
  if (asset.eligibility_status === "UNSUITABLE") return "ASSET_UNSUITABLE";
  if (asset.eligibility_status === "NEEDS_REVIEW") return "ASSET_NEEDS_REVIEW";
  if (!asset.width || !asset.height || asset.width < input.minimumWidth || asset.height < input.minimumHeight)
    return "ASSET_TOO_SMALL";
  if (!matchesPreferredAspectRatio(asset, input.preferredAspectRatios))
    return "ASSET_WRONG_ASPECT_RATIO";
  if (!input.allowedSourceTypes.includes(sourceTypeForAsset(asset)))
    return "NO_APPROVED_ASSETS";
  if (input.requiredTags?.length) {
    const tags = new Set((asset.subject_tags ?? []).map((tag) => tag.toLowerCase()));
    if (!input.requiredTags.some((tag) => tags.has(tag.toLowerCase())))
      return "NO_APPROVED_ASSETS";
  }
  return null;
}

export function assetPriority(asset: AssetPolicyRecord) {
  const source = sourceTypeForAsset(asset);
  if (source === "CUSTOMER_UPLOAD") return asset.is_preferred ? 0 : 1;
  if (source === "WEBSITE") return asset.is_preferred ? 2 : 3;
  return 4;
}

export function rankEligibleAssets(
  assets: AssetPolicyRecord[],
  input: Parameters<typeof policyReasonForAsset>[1],
) {
  const seen = new Set<string>();
  const excluded: Array<{ assetId: string; reasonCode: AssetSelectionReasonCode }> = [];
  const eligible = assets.filter((asset) => {
    const reason = policyReasonForAsset(asset, input);
    if (reason) {
      excluded.push({ assetId: asset.id, reasonCode: reason });
      return false;
    }
    const fingerprint = asset.source_fingerprint || asset.id;
    if (seen.has(fingerprint)) {
      excluded.push({ assetId: asset.id, reasonCode: "ASSET_DUPLICATE" });
      return false;
    }
    seen.add(fingerprint);
    return true;
  });
  eligible.sort((a, b) =>
    assetPriority(a) - assetPriority(b) ||
    (b.width ?? 0) * (b.height ?? 0) - (a.width ?? 0) * (a.height ?? 0) ||
    a.id.localeCompare(b.id),
  );
  return { eligible, excluded };
}

export function selectAssetsForRequest(
  assets: AssetPolicyRecord[],
  input: Parameters<typeof policyReasonForAsset>[1] & {
    requiredImageCount: number;
  },
) {
  const ranked = rankEligibleAssets(assets, input);
  const selected = ranked.eligible.slice(0, Math.max(0, input.requiredImageCount));
  if (selected.length >= input.requiredImageCount)
    return {
      assets: selected,
      fallback: "NONE" as const,
      reasonCodes: [] as AssetSelectionReasonCode[],
      excluded: ranked.excluded,
    };
  const reasonCodes = [...new Set(ranked.excluded.map((item) => item.reasonCode))];
  return {
    assets: [] as AssetPolicyRecord[],
    fallback: "TYPOGRAPHY" as const,
    reasonCodes: reasonCodes.length
      ? reasonCodes
      : (["NO_APPROVED_ASSETS"] as AssetSelectionReasonCode[]),
    excluded: ranked.excluded,
  };
}

export function classifyWebsiteImage(input: {
  mimeType: string;
  width?: number | null;
  height?: number | null;
  assetUrl: string;
  duplicate: boolean;
}): AssetEligibilityStatus {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(input.mimeType))
    return "UNSUITABLE";
  if (input.duplicate) return "UNSUITABLE";
  const path = input.assetUrl.toLowerCase();
  if (/(favicon|icon|sprite|tracking|pixel|spacer|placeholder|logo[-_.]?(small|icon)|\.gif)/.test(path))
    return "UNSUITABLE";
  if (!input.width || !input.height || Math.min(input.width, input.height) < 320)
    return "UNSUITABLE";
  const ratio = input.width / input.height;
  if (/(background|texture|pattern|decorative)/.test(path)) return "NEEDS_REVIEW";
  if (Math.min(input.width, input.height) < 600 || ratio < 0.5 || ratio > 2)
    return "NEEDS_REVIEW";
  return "READY_TO_USE";
}
