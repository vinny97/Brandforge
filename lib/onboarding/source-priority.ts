import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { isLicensedStockImagesEnabled } from "@/lib/config/features";
import { LicensedStockService } from "@/lib/stock/service";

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
  | { kind: "CUSTOMER_UPLOAD"; assetIds: string[] }
  | { kind: "VERIFIED_WEBSITE"; promotedAssetIds: string[] }
  | { kind: "LICENSED_STOCK"; assetIds: string[] }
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
  /** A factual, generic query — never a claim that stock depicts this business. */
  stockQuery?: string;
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
  if (customerUploads.length)
    return {
      kind: "CUSTOMER_UPLOAD",
      assetIds: customerUploads.map((asset) => asset.id),
    };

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
  if (!websiteAssets.length) {
    const existingStockAssets = assets.filter(
      (asset) =>
        asset.source === "STOCK" &&
        asset.approval_status === "APPROVED" &&
        asset.eligibility_status === "READY_TO_USE" &&
        usablePhoto(asset),
    );
    if (existingStockAssets.length)
      return {
        kind: "LICENSED_STOCK",
        assetIds: existingStockAssets.map((asset) => asset.id),
      };
    // External images are an opt-in supporting route, never presented as the
    // customer's premises, products, staff or proof. A failed provider must
    // be invisible to the customer and fall through to the AI route.
    if (isLicensedStockImagesEnabled() && input.stockQuery?.trim()) {
      try {
        const service = new LicensedStockService(input.database);
        const results = await service.searchPhotos({
          query: input.stockQuery.trim().slice(0, 160),
          orientation: "portrait",
          minimumWidth: 1080,
          minimumHeight: 1350,
          pageSize: 8,
          safeSearch: true,
        });
        const candidate = results.find(
          (result) => result.width >= 1080 && result.height >= 1350,
        );
        if (candidate) {
          const imported = await service.importForUse(candidate, {
            workspaceId: input.workspaceId,
            brandId: input.brandId,
            intendedUsage: "lifestyle_context",
          });
          return { kind: "LICENSED_STOCK", assetIds: [imported.assetId] };
        }
      } catch (error) {
        console.warn("Onboarding licensed stock fallback was unavailable", {
          brandId: input.brandId,
          reason: error instanceof Error ? error.message : "UNKNOWN",
        });
      }
    }
    return { kind: "AI_FALLBACK" };
  }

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
