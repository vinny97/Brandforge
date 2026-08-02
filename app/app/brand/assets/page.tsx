import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { BrandImageLibrary } from "@/components/brand/brand-image-library";
import { DiscoveredWebsiteAssets } from "@/components/brand/discovered-website-assets";
import { refreshWebsiteAssets } from "@/app/actions/asset-management";
import { VisualReadinessCard } from "@/components/brand/visual-readiness-card";
import { requireUser } from "@/lib/auth/require-user";
import { getCurrentWorkspace } from "@/lib/auth/workspace-access";
import { getBrandLibraryData } from "@/lib/brand-library/data";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { assessBrandVisualReadiness } from "@/lib/creatives/assets";
import {
  isAdaptiveVisualSelectionEnabled,
  isFirecrawlAssetDiscoveryEnabled,
  isWebsiteAssetApprovalEnabled,
} from "@/lib/config/features";

export default async function BrandAssetsPage({
  searchParams,
}: {
  searchParams: Promise<{ brandId?: string }>;
}) {
  const user = await requireUser();
  const membership = await getCurrentWorkspace(user.id);
  if (!membership) return null;
  const query = await searchParams;
  const database = createSupabaseAdminClient();
  let brandQuery = database
    .from("brands")
    .select("id,name,industry,website_url")
    .eq("workspace_id", membership.workspace_id);
  if (query.brandId) brandQuery = brandQuery.eq("id", query.brandId);
  const { data: brands, error } = await brandQuery
    .order("updated_at", { ascending: false })
    .limit(1);
  if (error) throw error;
  const brand = brands?.[0];
  if (!brand) return null;
  const library = await getBrandLibraryData({
    workspaceId: membership.workspace_id,
    brandId: brand.id,
  });
  const websiteAssetApprovalEnabled = isWebsiteAssetApprovalEnabled();
  const canRefreshWebsiteAssets =
    Boolean(brand.website_url) &&
    isFirecrawlAssetDiscoveryEnabled() &&
    isAdaptiveVisualSelectionEnabled();
  const [
    { data: discoveredRows, error: discoveredError },
    { count: offeringCount },
  ] = await Promise.all([
    websiteAssetApprovalEnabled
      ? database
          .from("business_research_assets")
          .select(
            "id,approval_status,inferred_asset_type,classification,is_preferred,do_not_use,page_url,page_title,nearby_heading,width,height,metadata,candidate_url",
          )
          .eq("workspace_id", membership.workspace_id)
          .eq("brand_id", brand.id)
          .order("created_at", { ascending: false })
          .limit(60)
      : Promise.resolve({ data: [], error: null }),
    database
      .from("products_services")
      .select("id", { count: "exact", head: true })
      .eq("brand_id", brand.id)
      .eq("is_active", true),
  ]);
  if (discoveredError) throw discoveredError;
  const discoveredAssets = await Promise.all(
    (discoveredRows ?? []).map(async (asset) => {
      const { data } = await database.storage
        .from(process.env.SUPABASE_ASSET_BUCKET || "brandforge-assets")
        .createSignedUrl(asset.candidate_url, 3_600);
      return { ...asset, imageUrl: data?.signedUrl ?? null };
    }),
  );
  const readiness = assessBrandVisualReadiness({
    assets: library.assets,
    businessType: brand.industry,
    expectedProductOrServiceCount: offeringCount ?? 0,
  });

  return (
    <div className="mx-auto max-w-6xl pb-12">
      <div className="mb-7 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow mb-3">{brand.name}</p>
          <h1 className="text-4xl font-semibold tracking-[-.05em]">
            Images BrandForge can use
          </h1>
          <p className="mt-2 max-w-2xl text-[#6c6962]">
            Uploaded images are approved for creative use straight away. Prefer
            the strongest options or exclude anything that should never appear.
          </p>
        </div>
        <Link
          href={`/app/brands/${brand.id}`}
          className="inline-flex items-center gap-2 text-sm font-semibold text-[#7145b7]"
        >
          Open full brand <ArrowRight size={15} />
        </Link>
      </div>
      <VisualReadinessCard
        assessment={readiness}
        proposedCount={
          discoveredAssets.filter(
            (asset) => asset.approval_status === "PENDING" && !asset.do_not_use,
          ).length
        }
      />
      {canRefreshWebsiteAssets && (
        <form action={refreshWebsiteAssets} className="mb-7">
          <input type="hidden" name="brandId" value={brand.id} />
          <button className="rounded-full border border-[#dedbd3] bg-white px-4 py-2 text-sm font-semibold text-[#4d4942] shadow-sm transition hover:border-[#75479a] hover:text-[#75479a]">
            Refresh website images
          </button>
        </form>
      )}
      {websiteAssetApprovalEnabled && (
        <DiscoveredWebsiteAssets brandId={brand.id} assets={discoveredAssets} />
      )}
      <BrandImageLibrary brandId={brand.id} assets={library.assets} />
    </div>
  );
}
