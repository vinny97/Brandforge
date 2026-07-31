import type { AvailableAssetSummary } from "./types";

type StrategyAsset = {
  id: string;
  type: string;
  width: number | null;
  height: number | null;
  subject_tags: string[] | null;
  approval_status: string;
  eligibility_status: string;
  do_not_use: boolean;
  metadata?: Record<string, unknown> | null;
};

export function summariseAvailableAssets(
  assets: StrategyAsset[],
): AvailableAssetSummary {
  const eligible = assets.filter(
    (asset) =>
      asset.approval_status === "APPROVED" &&
      asset.eligibility_status === "READY_TO_USE" &&
      !asset.do_not_use &&
      Boolean(asset.width && asset.height),
  );
  const byType = eligible.reduce<Record<string, number>>((summary, asset) => {
    summary[asset.type] = (summary[asset.type] ?? 0) + 1;
    return summary;
  }, {});
  return {
    totalApprovedAssets: eligible.length,
    byType,
    strongCandidates: eligible
      .sort(
        (left, right) =>
          (right.width ?? 0) * (right.height ?? 0) -
          (left.width ?? 0) * (left.height ?? 0),
      )
      .slice(0, 12)
      .map((asset) => ({
        id: asset.id,
        type: asset.type,
        description:
          typeof asset.metadata?.description === "string"
            ? asset.metadata.description.slice(0, 240)
            : asset.subject_tags?.join(", ") || asset.type,
        width: asset.width!,
        height: asset.height!,
        qualityScore: Math.min(
          1,
          ((asset.width ?? 0) * (asset.height ?? 0)) / (1600 * 1600),
        ),
        relevanceTags: asset.subject_tags ?? [],
        recentUsageCount: 0,
      })),
  };
}
