import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

type AssetRow = {
  id: string;
  source: string;
  type: string;
  approval_status: string;
  eligibility_status: string;
  do_not_use: boolean;
  width: number | null;
  height: number | null;
  metadata: Record<string, unknown> | null;
};

export type OnboardingVisualSourcePlan =
  | { kind: "CUSTOMER_UPLOAD" }
  | { kind: "VERIFIED_WEBSITE"; promotedAssetIds: string[] }
  | { kind: "AI_FALLBACK" };

function usablePhoto(asset: AssetRow) {
  return (
    !asset.do_not_use &&
    asset.type !== "LOGO" &&
    asset.type !== "SCREENSHOT" &&
    (asset.width ?? 0) >= 600 &&
    (asset.height ?? 0) >= 600
  );
}

/**
 * Makes the source order explicit for free previews. Website files have already
 * been copied to private storage from the verified scanned domain. They are
 * promoted for this onboarding run only when the business supplied no usable
 * photo of its own.
 */
export async function prepareOnboardingVisualSources(input: {
  database: SupabaseClient;
  workspaceId: string;
  brandId: string;
}): Promise<OnboardingVisualSourcePlan> {
  const { data, error } = await input.database
    .from("assets")
    .select(
      "id,source,type,approval_status,eligibility_status,do_not_use,width,height,metadata",
    )
    .eq("workspace_id", input.workspaceId)
    .eq("brand_id", input.brandId);
  if (error) throw error;
  const assets = (data ?? []) as AssetRow[];
  const customerUploads = assets.filter(
    (asset) =>
      asset.source === "UPLOAD" &&
      asset.approval_status === "APPROVED" &&
      asset.eligibility_status === "READY_TO_USE" &&
      usablePhoto(asset),
  );
  if (customerUploads.length) return { kind: "CUSTOMER_UPLOAD" };

  const alreadyPromotedWebsiteAssets = assets.filter(
    (asset) =>
      asset.source === "WEBSITE_IMPORT" &&
      asset.approval_status === "APPROVED" &&
      asset.eligibility_status === "READY_TO_USE" &&
      asset.metadata?.sourceProvenance === "FIRECRAWL_CONFIRMED_DOMAIN" &&
      usablePhoto(asset),
  );
  if (alreadyPromotedWebsiteAssets.length)
    return {
      kind: "VERIFIED_WEBSITE",
      promotedAssetIds: alreadyPromotedWebsiteAssets.map((asset) => asset.id),
    };

  const websiteAssets = assets.filter(
    (asset) =>
      asset.source === "WEBSITE_IMPORT" &&
      asset.approval_status === "PENDING" &&
      asset.eligibility_status === "NEEDS_REVIEW" &&
      asset.metadata?.sourceProvenance === "FIRECRAWL_CONFIRMED_DOMAIN" &&
      usablePhoto(asset),
  );
  if (!websiteAssets.length) return { kind: "AI_FALLBACK" };

  const promotedAssetIds = websiteAssets.map((asset) => asset.id);
  for (const asset of websiteAssets) {
    const { error: updateError } = await input.database
      .from("assets")
      .update({
        approval_status: "APPROVED",
        eligibility_status: "READY_TO_USE",
        metadata: {
          ...(asset.metadata ?? {}),
          onboardingSource: "VERIFIED_WEBSITE_AUTO_APPROVED",
          onboardingSourceApprovedAt: new Date().toISOString(),
        },
      })
      .eq("id", asset.id)
      .eq("workspace_id", input.workspaceId)
      .eq("brand_id", input.brandId);
    if (updateError) throw updateError;
  }
  return { kind: "VERIFIED_WEBSITE", promotedAssetIds };
}
