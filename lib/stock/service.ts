import "server-only";

import { randomUUID } from "node:crypto";
import sharp from "sharp";
import type { SupabaseClient } from "@supabase/supabase-js";
import { assertSafeWebsiteUrl } from "@/lib/websites/safe-analyzer";
import { SupabaseAssetStorage } from "@/lib/storage/supabase";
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
    private readonly provider?: StockProvider,
  ) {}

  searchPhotos(request: StockSearchRequest) {
    return (this.provider ?? getStockProvider()).searchPhotos(request);
  }

  async registerUse(result: StockSearchResult, context: StockUsageContext) {
    await (this.provider ?? getStockProvider()).registerUse(result, context);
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

  async importForUse(result: StockSearchResult, context: StockUsageContext) {
    const registered = await this.registerUse(result, context);
    const { data: existing, error: existingError } = await this.database
      .from("assets")
      .select("id")
      .eq("workspace_id", context.workspaceId)
      .eq("brand_id", context.brandId)
      .eq("metadata->>stockProvider", result.provenance.provider)
      .eq("metadata->>stockProviderAssetId", result.provenance.providerAssetId)
      .maybeSingle();
    if (existingError) throw existingError;
    if (existing)
      return { assetId: existing.id, provenance: registered.provenance };
    const safeUrl = await assertSafeWebsiteUrl(result.imageUrl);
    const response = await fetch(safeUrl, {
      redirect: "error",
      signal: AbortSignal.timeout(20_000),
      headers: { Accept: "image/*" },
    });
    if (!response.ok)
      throw new Error("The licensed image could not be downloaded.");
    const mimeType = response.headers.get("content-type")?.split(";", 1)[0];
    if (
      !mimeType ||
      !["image/jpeg", "image/png", "image/webp"].includes(mimeType)
    )
      throw new Error("The stock provider returned an unsupported image type.");
    const bytes = Buffer.from(await response.arrayBuffer());
    if (!bytes.length || bytes.byteLength > 15_000_000)
      throw new Error("The licensed image is empty or too large.");
    const metadata = await sharp(bytes, {
      failOn: "error",
      limitInputPixels: 50_000_000,
    }).metadata();
    if (!metadata.width || !metadata.height)
      throw new Error("The licensed image dimensions could not be read.");
    const assetId = randomUUID();
    const stored = await new SupabaseAssetStorage().upload({
      workspaceId: context.workspaceId,
      brandId: context.brandId,
      assetId,
      kind: "generated",
      bytes,
      mimeType,
      fileName:
        mimeType === "image/png"
          ? ".png"
          : mimeType === "image/webp"
            ? ".webp"
            : ".jpg",
    });
    const { error } = await this.database.from("assets").insert({
      id: assetId,
      workspace_id: context.workspaceId,
      brand_id: context.brandId,
      type: "REFERENCE_IMAGE",
      source: "STOCK",
      storage_bucket: stored.bucket,
      storage_path: stored.path,
      mime_type: mimeType,
      width: metadata.width,
      height: metadata.height,
      file_size_bytes: bytes.byteLength,
      approval_status: "APPROVED",
      eligibility_status: "READY_TO_USE",
      metadata: {
        stockAssetId: registered.stockAssetId,
        stockProvider: result.provenance.provider,
        stockProviderAssetId: result.provenance.providerAssetId,
        stockProvenance: registered.provenance,
        altText: result.altText,
      },
    });
    if (error) {
      await new SupabaseAssetStorage()
        .delete({ path: stored.path })
        .catch(() => undefined);
      throw error;
    }
    return { assetId, provenance: registered.provenance };
  }

  async registerExistingUse(stockAssetId: string, context: StockUsageContext) {
    const registeredUseAt = new Date().toISOString();
    const { error } = await this.database.from("stock_asset_usages").insert({
      workspace_id: context.workspaceId,
      brand_id: context.brandId,
      stock_asset_id: stockAssetId,
      slideshow_id: context.slideshowId ?? null,
      slideshow_slide_id: context.slideshowSlideId ?? null,
      intended_usage: context.intendedUsage,
      registered_use_at: registeredUseAt,
    });
    if (error) throw error;
    return { registeredUseAt };
  }
}
