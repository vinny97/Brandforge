import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { getStockProvider } from "./provider-registry";
import type {
  StockProvider,
  StockSearchRequest,
  StockSearchResult,
  StockUsageContext,
} from "./providers";

export class LicensedStockService {
  constructor(
    private readonly database: SupabaseClient,
    private readonly provider: StockProvider = getStockProvider(),
  ) {}

  searchPhotos(request: StockSearchRequest) {
    return this.provider.searchPhotos(request);
  }

  async registerUse(result: StockSearchResult, context: StockUsageContext) {
    await this.provider.registerUse(result, context);
    const registeredUseAt = new Date().toISOString();
    const { data: stockAsset, error } = await this.database
      .from("stock_assets")
      .upsert(
        {
          provider: result.provenance.provider,
          provider_asset_id: result.provenance.providerAssetId,
          photographer_name: result.provenance.photographerName ?? null,
          photographer_url: result.provenance.photographerUrl ?? null,
          provider_page_url: result.provenance.providerPageUrl ?? null,
          licence_name: result.provenance.licenceName,
          licence_url: result.provenance.licenceUrl ?? null,
          terms_version: result.provenance.termsVersion ?? null,
          original_asset_url: result.provenance.originalAssetUrl,
          retrieved_at: result.provenance.retrievedAt,
          metadata: {
            width: result.width,
            height: result.height,
            altText: result.altText,
            selectedImageUrl: result.imageUrl,
          },
        },
        { onConflict: "provider,provider_asset_id" },
      )
      .select("id")
      .single();
    if (error) throw error;
    const { error: usageError } = await this.database
      .from("stock_asset_usages")
      .insert({
        workspace_id: context.workspaceId,
        brand_id: context.brandId,
        stock_asset_id: stockAsset.id,
        slideshow_id: context.slideshowId ?? null,
        slideshow_slide_id: context.slideshowSlideId ?? null,
        intended_usage: context.intendedUsage,
        registered_use_at: registeredUseAt,
      });
    if (usageError) throw usageError;
    return {
      stockAssetId: stockAsset.id,
      provenance: {
        ...result.provenance,
        intendedUsage: context.intendedUsage,
        registeredUseAt,
      },
    };
  }
}
