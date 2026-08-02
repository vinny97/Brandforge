export const ASSET_SELECTION_REASON_CODES = [
  "NO_APPROVED_ASSETS",
  "ASSET_PENDING_APPROVAL",
  "ASSET_DO_NOT_USE",
  "ASSET_TOO_SMALL",
  "ASSET_UNSUPPORTED_FORMAT",
  "ASSET_WRONG_ASPECT_RATIO",
  "ASSET_NEEDS_REVIEW",
  "ASSET_NOT_RELEVANT",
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
  "ASSET_VARIATION",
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
  metadata?: Record<string, unknown> | null;
};

export const ASSET_SELECTION_DECISION_CODES = [
  "RELEVANCE_MATCH",
  "USER_SELECTED_ASSET",
  "PRESERVED_FROM_PREVIOUS_VERSION",
  "SOURCE_PRIORITY",
  "RECENT_USAGE_AVOIDED",
  "USER_INPUT_REQUIRED",
  "INTENTIONAL_TYPOGRAPHY_SELECTED",
] as const;
export type AssetSelectionDecisionCode =
  (typeof ASSET_SELECTION_DECISION_CODES)[number];

export function sourceTypeForAsset(
  asset: Pick<AssetPolicyRecord, "source" | "type">,
): AssetSourceType {
  if (asset.source === "UPLOAD") return "CUSTOMER_UPLOAD";
  if (asset.source === "WEBSITE_IMPORT") return "WEBSITE";
  if (asset.source === "AI_GENERATED") return "AI_GENERATED";
  if (asset.source === "STOCK") return "STOCK";
  if (asset.source === "DERIVED") return "ASSET_VARIATION";
  if (asset.type === "PRODUCT_IMAGE") return "PRODUCT";
  if (asset.type === "SCREENSHOT") return "SCREENSHOT";
  return "BRAND_LIBRARY";
}

export function aspectRatio(
  asset: Pick<AssetPolicyRecord, "width" | "height">,
) {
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
    /** Permit a renderer to letterbox a real asset instead of replacing it. */
    allowFlexibleAspectRatio?: boolean;
  },
): AssetSelectionReasonCode | null {
  if (asset.do_not_use) return "ASSET_DO_NOT_USE";
  if (asset.approval_status === "PENDING") return "ASSET_PENDING_APPROVAL";
  if (asset.approval_status !== "APPROVED") return "NO_APPROVED_ASSETS";
  if (asset.eligibility_status === "UNSUITABLE") return "ASSET_UNSUITABLE";
  if (asset.eligibility_status === "NEEDS_REVIEW") return "ASSET_NEEDS_REVIEW";
  if (
    !asset.width ||
    !asset.height ||
    asset.width < input.minimumWidth ||
    asset.height < input.minimumHeight
  )
    return "ASSET_TOO_SMALL";
  if (
    !input.allowFlexibleAspectRatio &&
    !matchesPreferredAspectRatio(asset, input.preferredAspectRatios)
  )
    return "ASSET_WRONG_ASPECT_RATIO";
  if (!input.allowedSourceTypes.includes(sourceTypeForAsset(asset)))
    return "NO_APPROVED_ASSETS";
  if (input.requiredTags?.length) {
    const tags = new Set(
      (asset.subject_tags ?? []).map((tag) => tag.toLowerCase()),
    );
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

const relevanceStopWords = new Set([
  "about",
  "after",
  "and",
  "brand",
  "business",
  "campaign",
  "content",
  "for",
  "from",
  "into",
  "new",
  "our",
  "post",
  "promote",
  "that",
  "the",
  "this",
  "with",
  "your",
]);

function relevanceTerms(values: string[] | undefined) {
  return [
    ...new Set(
      (values ?? [])
        .flatMap((value) => value.toLowerCase().split(/[^a-z0-9]+/))
        .filter((value) => value.length >= 3 && !relevanceStopWords.has(value)),
    ),
  ];
}

function assetRelevanceText(asset: AssetPolicyRecord) {
  const metadata = asset.metadata ?? {};
  const sourcePage = [
    metadata.source_url,
    metadata.sourceUrl,
    metadata.original_url,
    metadata.originalUrl,
    metadata.sourcePageUrl,
    metadata.sourcePageTitle,
    metadata.sourcePageHeading,
    metadata.sourcePageText,
    metadata.relatedProductOrService,
  ]
    .filter((value): value is string => typeof value === "string")
    .join(" ");
  return [...(asset.subject_tags ?? []), sourcePage].join(" ").toLowerCase();
}

export function relevanceScoreForAsset(
  asset: AssetPolicyRecord,
  input: { relevanceTags?: string[]; requestedPostType?: string },
) {
  const terms = relevanceTerms([
    ...(input.relevanceTags ?? []),
    ...(input.requestedPostType ? [input.requestedPostType] : []),
  ]);
  if (!terms.length) return 0;
  const text = assetRelevanceText(asset);
  return terms.reduce(
    (score, term) => score + (text.includes(term) ? 1 : 0),
    0,
  );
}

export function rankEligibleAssets(
  assets: AssetPolicyRecord[],
  input: Parameters<typeof policyReasonForAsset>[1] & {
    relevanceTags?: string[];
    requestedPostType?: string;
    requireRelevantAsset?: boolean;
    recentAssetIds?: string[];
  },
) {
  const seen = new Set<string>();
  const excluded: Array<{
    assetId: string;
    reasonCode: AssetSelectionReasonCode;
  }> = [];
  let eligible = assets.filter((asset) => {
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
  const relevance = new Map(
    eligible.map((asset) => [asset.id, relevanceScoreForAsset(asset, input)]),
  );
  if (
    input.requireRelevantAsset &&
    relevanceTerms([
      ...(input.relevanceTags ?? []),
      ...(input.requestedPostType ? [input.requestedPostType] : []),
    ]).length
  ) {
    const relevant = eligible.filter(
      (asset) => (relevance.get(asset.id) ?? 0) > 0,
    );
    if (relevant.length) {
      for (const asset of eligible) {
        if (!relevant.includes(asset))
          excluded.push({
            assetId: asset.id,
            reasonCode: "ASSET_NOT_RELEVANT",
          });
      }
      eligible = relevant;
    } else {
      for (const asset of eligible)
        excluded.push({ assetId: asset.id, reasonCode: "ASSET_NOT_RELEVANT" });
      eligible = [];
    }
  }
  const recentlyUsed = new Set(input.recentAssetIds ?? []);
  eligible.sort(
    (a, b) =>
      (relevance.get(b.id) ?? 0) - (relevance.get(a.id) ?? 0) ||
      Number(recentlyUsed.has(a.id)) - Number(recentlyUsed.has(b.id)) ||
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
    relevanceTags?: string[];
    requestedPostType?: string;
    requireRelevantAsset?: boolean;
    recentAssetIds?: string[];
  },
) {
  const ranked = rankEligibleAssets(assets, input);
  const selected = ranked.eligible.slice(
    0,
    Math.max(0, input.requiredImageCount),
  );
  if (selected.length >= input.requiredImageCount) {
    const selectedAsset = selected[0];
    const selectionReasonCodes: AssetSelectionDecisionCode[] = [
      "SOURCE_PRIORITY",
    ];
    if (selectedAsset && relevanceScoreForAsset(selectedAsset, input) > 0)
      selectionReasonCodes.unshift("RELEVANCE_MATCH");
    if (
      !selected.some((asset) =>
        (input.recentAssetIds ?? []).includes(asset.id),
      ) &&
      ranked.eligible.some((asset) =>
        (input.recentAssetIds ?? []).includes(asset.id),
      )
    )
      selectionReasonCodes.push("RECENT_USAGE_AVOIDED");
    return {
      assets: selected,
      fallback: "NONE" as const,
      reasonCodes: [] as AssetSelectionReasonCode[],
      selectionReasonCodes,
      excluded: ranked.excluded,
    };
  }
  const reasonCodes = [
    ...new Set(ranked.excluded.map((item) => item.reasonCode)),
  ];
  return {
    assets: [] as AssetPolicyRecord[],
    fallback: "USER_INPUT_REQUIRED" as const,
    reasonCodes: reasonCodes.length
      ? reasonCodes
      : (["NO_APPROVED_ASSETS"] as AssetSelectionReasonCode[]),
    selectionReasonCodes: [
      "USER_INPUT_REQUIRED",
    ] as AssetSelectionDecisionCode[],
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
  if (!["image/jpeg", "image/png", "image/webp"].includes(input.mimeType))
    return "UNSUITABLE";
  if (input.duplicate) return "UNSUITABLE";
  const path = input.assetUrl.toLowerCase();
  if (
    /(favicon|icon|sprite|tracking|pixel|spacer|placeholder|logo[-_.]?(small|icon)|\.gif)/.test(
      path,
    )
  )
    return "UNSUITABLE";
  if (
    !input.width ||
    !input.height ||
    Math.min(input.width, input.height) < 320
  )
    return "UNSUITABLE";
  const ratio = input.width / input.height;
  if (/(background|texture|pattern|decorative)/.test(path))
    return "NEEDS_REVIEW";
  if (Math.min(input.width, input.height) < 600 || ratio < 0.5 || ratio > 2)
    return "NEEDS_REVIEW";
  return "READY_TO_USE";
}
