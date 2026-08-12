import {
  aspectRatio,
  rankEligibleAssets,
  relevanceScoreForAsset,
  sourceTypeForAsset,
  type AssetPolicyRecord,
} from "./asset-policy";

export const SEMANTIC_ASSET_SLOTS = [
  "hero_image",
  "product_image",
  "service_image",
  "app_screenshot",
  "before_image",
  "after_image",
  "person_image",
  "background_image",
] as const;
export type SemanticAssetSlot = (typeof SEMANTIC_ASSET_SLOTS)[number];

export type SemanticAssetSource =
  | "CUSTOMER_UPLOAD"
  | "WEBSITE"
  | "CONNECTED_SOCIAL"
  | "STOCK"
  | "AI";

export type SemanticAssetCandidate = {
  assetId: string;
  source: SemanticAssetSource;
  semanticAssetType: string;
  relevanceScore: number;
  qualityScore: number;
  cropCompatibility: number;
  approvalStatus: AssetPolicyRecord["approval_status"];
  preferred: boolean;
  duplicatePenalty: number;
  recentUsePenalty: number;
  resolverScore: number;
  reason: "SELECTED" | "LOWER_RANKED" | "REJECTED";
  rejectionReason?: string;
};

export type SemanticSlotResolution = {
  slot: SemanticAssetSlot;
  candidates: SemanticAssetCandidate[];
  selected: SemanticAssetCandidate | null;
  noMatchReason?: string;
};

export type BeforeAfterPairResolution = {
  valid: boolean;
  before: SemanticAssetCandidate | null;
  after: SemanticAssetCandidate | null;
  confidence: number;
  reason?: string;
};

export type SemanticAssetResolution = {
  slots: Record<SemanticAssetSlot, SemanticSlotResolution>;
  beforeAfterPair: BeforeAfterPairResolution;
};

function source(asset: AssetPolicyRecord): SemanticAssetSource {
  if (asset.source === "CONNECTED_SOCIAL") return "CONNECTED_SOCIAL";
  if (asset.source === "STOCK") return "STOCK";
  if (asset.source === "AI_GENERATED") return "AI";
  return sourceTypeForAsset(asset) === "CUSTOMER_UPLOAD"
    ? "CUSTOMER_UPLOAD"
    : "WEBSITE";
}

function compatible(slot: SemanticAssetSlot, asset: AssetPolicyRecord) {
  const type = asset.type.toLowerCase();
  const tags =
    `${asset.subject_tags?.join(" ") ?? ""} ${JSON.stringify(asset.metadata ?? {})}`.toLowerCase();
  if (slot === "product_image") return type === "product_image";
  if (slot === "service_image")
    return type === "service_image" || /service|job|work/.test(tags);
  if (slot === "app_screenshot")
    return (
      type === "screenshot" || /screenshot|dashboard|interface|app/.test(tags)
    );
  if (slot === "before_image")
    return /before/.test(type) || /before|earlier|original/.test(tags);
  if (slot === "after_image")
    return (
      /after/.test(type) || /after|later|completed|result/.test(tags)
    );
  if (slot === "person_image")
    return /person|team|founder|staff|portrait/.test(`${type} ${tags}`);
  if (slot === "background_image")
    return !/logo|icon|favicon|sprite/.test(`${type} ${tags}`);
  return !/logo|icon|favicon|sprite/.test(`${type} ${tags}`);
}

function quality(asset: AssetPolicyRecord) {
  const pixels = Math.max(0, (asset.width ?? 0) * (asset.height ?? 0));
  return Math.min(1, pixels / (1200 * 1200));
}

function cropCompatibility(
  asset: AssetPolicyRecord,
  preferredAspectRatios: string[],
) {
  if (!preferredAspectRatios.length) return 1;
  const ratio = aspectRatio(asset);
  if (!ratio) return 0;
  return Math.max(
    0,
    ...preferredAspectRatios.map((value) => {
      const [width, height] = value.split(":").map(Number);
      return width && height
        ? Math.max(0, 1 - Math.abs(ratio - width / height))
        : 0;
    }),
  );
}

function score(input: {
  relevance: number;
  quality: number;
  crop: number;
  source: SemanticAssetSource;
  preferred: boolean;
  recent: boolean;
}) {
  // Relevance is deliberately dominant: an unrelated upload must not win.
  const sourceBonus =
    input.source === "CUSTOMER_UPLOAD"
      ? 0.09
      : input.source === "WEBSITE"
        ? 0.06
        : input.source === "STOCK"
          ? 0.025
          : 0;
  return Math.max(
    0,
    Math.min(
      1,
      input.relevance * 0.54 +
        input.quality * 0.2 +
        input.crop * 0.12 +
        sourceBonus +
        (input.preferred ? 0.05 : 0) -
        (input.recent ? 0.05 : 0),
    ),
  );
}

function pairKey(asset: AssetPolicyRecord) {
  const metadata = asset.metadata ?? {};
  const value =
    metadata.pairKey ??
    metadata.pair_key ??
    metadata.contextKey ??
    metadata.context_key;
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

export function resolveSemanticAssets(input: {
  assets: AssetPolicyRecord[];
  requiredSlots: SemanticAssetSlot[];
  relevanceTags?: string[];
  requestedPostType?: string;
  preferredAspectRatios?: string[];
  recentAssetIds?: string[];
}): SemanticAssetResolution {
  const preferredAspectRatios = input.preferredAspectRatios ?? ["4:5", "1:1"];
  const recent = new Set(input.recentAssetIds ?? []);
  const ranked = rankEligibleAssets(input.assets, {
    minimumWidth: 300,
    minimumHeight: 300,
    preferredAspectRatios: [],
    allowFlexibleAspectRatio: true,
    allowedSourceTypes: [
      "CUSTOMER_UPLOAD",
      "WEBSITE",
      "BRAND_LIBRARY",
      "PRODUCT",
      "SCREENSHOT",
      "STOCK",
    ],
    relevanceTags: input.relevanceTags,
    requestedPostType: input.requestedPostType,
    recentAssetIds: input.recentAssetIds,
  });
  const slots = Object.fromEntries(
    SEMANTIC_ASSET_SLOTS.map((slot) => {
      const candidates = ranked.eligible
        .filter((asset) => compatible(slot, asset))
        .map((asset) => {
          const relevance = Math.min(
            1,
            relevanceScoreForAsset(asset, input) /
              Math.max(1, input.relevanceTags?.length ?? 1),
          );
          const item: SemanticAssetCandidate = {
            assetId: asset.id,
            source: source(asset),
            semanticAssetType: asset.type,
            relevanceScore: relevance,
            qualityScore: quality(asset),
            cropCompatibility: cropCompatibility(asset, preferredAspectRatios),
            approvalStatus: asset.approval_status,
            preferred: asset.is_preferred,
            duplicatePenalty: 0,
            recentUsePenalty: recent.has(asset.id) ? 0.05 : 0,
            resolverScore: score({
              relevance,
              quality: quality(asset),
              crop: cropCompatibility(asset, preferredAspectRatios),
              source: source(asset),
              preferred: asset.is_preferred,
              recent: recent.has(asset.id),
            }),
            reason: "LOWER_RANKED",
          };
          return item;
        })
        .sort(
          (a, b) =>
            b.resolverScore - a.resolverScore ||
            a.assetId.localeCompare(b.assetId),
        );
      if (candidates[0]) candidates[0].reason = "SELECTED";
      const rejected = ranked.excluded.map((item) => ({
        assetId: item.assetId,
        source: "WEBSITE" as const,
        semanticAssetType: "UNKNOWN",
        relevanceScore: 0,
        qualityScore: 0,
        cropCompatibility: 0,
        approvalStatus: "REJECTED" as const,
        preferred: false,
        duplicatePenalty: item.reasonCode === "ASSET_DUPLICATE" ? 1 : 0,
        recentUsePenalty: 0,
        resolverScore: 0,
        reason: "REJECTED" as const,
        rejectionReason: item.reasonCode,
      }));
      return [
        slot,
        {
          slot,
          candidates: [...candidates, ...rejected],
          selected: candidates[0] ?? null,
          ...(candidates.length
            ? {}
            : { noMatchReason: "NO_COMPATIBLE_APPROVED_ASSET" }),
        },
      ];
    }),
  ) as Record<SemanticAssetSlot, SemanticSlotResolution>;
  const before = slots.before_image.selected;
  const after = slots.after_image.selected;
  const beforeRecord = before
    ? input.assets.find((asset) => asset.id === before.assetId)
    : null;
  const afterRecord = after
    ? input.assets.find((asset) => asset.id === after.assetId)
    : null;
  const sharedKey =
    beforeRecord &&
    afterRecord &&
    pairKey(beforeRecord) === pairKey(afterRecord)
      ? pairKey(beforeRecord)
      : null;
  const valid = Boolean(before && after && sharedKey);
  return {
    slots,
    beforeAfterPair: valid
      ? {
          valid: true,
          before,
          after,
          confidence: Math.min(before!.resolverScore, after!.resolverScore),
        }
      : {
          valid: false,
          before,
          after,
          confidence: 0,
          reason: "PAIR_NOT_VERIFIED",
        },
  };
}
