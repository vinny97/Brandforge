import "server-only";
import {
  matchesPreferredAspectRatio,
  policyReasonForAsset,
  relevanceScoreForAsset,
  sourceTypeForAsset,
  type AssetPolicyRecord,
} from "@/lib/assets/asset-policy";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { CreativeSourceCandidate } from "@/lib/creatives/sources";
import type { TikTokSlideshowStrategy } from "./types";
import type { SlideshowSourcePlan } from "./source-plan";
import { LicensedStockService } from "@/lib/stock/service";
import { buildStockSearchQuery, stockSearchRequest } from "@/lib/stock/query";
import { scoreStockCandidate } from "@/lib/stock/scoring";
import type { StockSearchResult } from "@/lib/stock/providers";

function boundedScore(value: unknown, fallback: number) {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.min(1, Math.max(0, value))
    : fallback;
}

function creativeSourceTypeForAsset(
  asset: AssetPolicyRecord,
): CreativeSourceCandidate["type"] {
  const origin = String(
    asset.metadata?.sourceType ?? asset.metadata?.assetOrigin ?? "",
  ).toLowerCase();
  if (/website.?capture/.test(origin)) return "website_capture";
  if (asset.type === "SCREENSHOT" || sourceTypeForAsset(asset) === "SCREENSHOT")
    return "product_screenshot";
  if (sourceTypeForAsset(asset) === "ASSET_VARIATION") return "asset_variation";
  if (sourceTypeForAsset(asset) === "CUSTOMER_UPLOAD") return "customer_upload";
  if (sourceTypeForAsset(asset) === "WEBSITE") return "approved_website_asset";
  if (sourceTypeForAsset(asset) === "STOCK") return "licensed_stock";
  return "brand_asset";
}

function assetCandidate(
  asset: AssetPolicyRecord,
  slide: TikTokSlideshowStrategy["slides"][number],
): CreativeSourceCandidate {
  const relevanceMatches = relevanceScoreForAsset(asset, {
    relevanceTags: [slide.message, slide.visualIntent],
    requestedPostType: slide.role,
  });
  const policyReason = policyReasonForAsset(asset, {
    minimumWidth: 600,
    minimumHeight: 600,
    preferredAspectRatios: [],
    allowedSourceTypes: [
      "CUSTOMER_UPLOAD",
      "WEBSITE",
      "BRAND_LIBRARY",
      "PRODUCT",
      "SCREENSHOT",
      "STOCK",
      "ASSET_VARIATION",
    ],
  });
  const sourceType = creativeSourceTypeForAsset(asset);
  const stockProvenance =
    asset.metadata?.stockProvenance &&
    typeof asset.metadata.stockProvenance === "object"
      ? (asset.metadata.stockProvenance as Record<string, unknown>)
      : {};
  const evidenceFit =
    sourceType === "licensed_stock"
      ? 0
      : ["product_screenshot", "website_capture"].includes(sourceType)
        ? 0.98
        : 0.9;
  return {
    type: sourceType,
    id: asset.id,
    relevance: Math.min(1, 0.68 + relevanceMatches * 0.12),
    quality: boundedScore(asset.metadata?.qualityScore, 0.82),
    formatFit: 0.86,
    aspectRatioFit: matchesPreferredAspectRatio(asset, ["9:16"]) ? 1 : 0.72,
    evidenceFit,
    freshness: 0.9,
    brandFit: 0.95,
    policyRejectionReason: policyReason ?? undefined,
    metadata: {
      assetType: asset.type,
      assetSource: asset.source,
      approvalStatus: asset.approval_status,
      excluded: asset.do_not_use,
      width: asset.width,
      height: asset.height,
      licenceName: stockProvenance.licenceName,
      licenceUrl: stockProvenance.licenceUrl,
      provider: asset.metadata?.stockProvider,
      providerAssetId: asset.metadata?.stockProviderAssetId,
      stockAssetId: asset.metadata?.stockAssetId,
      subjectTags: asset.subject_tags ?? [],
      evidenceKinds:
        sourceType === "licensed_stock"
          ? []
          : sourceType === "product_screenshot" ||
              sourceType === "website_capture"
            ? ["product_interface", "product_feature"]
            : /customer_evidence|testimonial_evidence|business_result/.test(
                  (asset.subject_tags ?? []).join(" "),
                )
              ? ["business_result", "testimonial", "customer_identity"]
              : [
                  "physical_product",
                  "business_location",
                  "founder_or_employee",
                ],
    },
  };
}

function virtualCandidates(
  slide: TikTokSlideshowStrategy["slides"][number],
): CreativeSourceCandidate[] {
  const candidates: CreativeSourceCandidate[] = [];
  for (const source of slide.preferredSourceTypes) {
    if (source === "structured_visual")
      candidates.push({
        type: "structured_visual" as const,
        relevance: 0.88,
        quality: 0.92,
        formatFit: 0.94,
        aspectRatioFit: 1,
        evidenceFit: 0.72,
        freshness: 1,
        brandFit: 0.94,
        metadata: { renderer: "structured-visual-v1" },
      });
    if (source === "riverflow_supporting_visual")
      candidates.push({
        type: "ai_supporting_visual" as const,
        relevance: 0.86,
        quality: 0.9,
        formatFit: 0.92,
        aspectRatioFit: 1,
        evidenceFit: 0.1,
        freshness: 1,
        brandFit: 0.82,
        metadata: {
          providerRoute: "riverflow_with_openai_fallback",
          compositionKey: `${slide.role}:${slide.creativeFormat}`,
        },
      });
    if (source === "typography")
      candidates.push({
        type: "typography" as const,
        relevance: slide.role === "cta" ? 0.92 : 0.45,
        quality: 0.9,
        formatFit: slide.role === "cta" ? 0.96 : 0.4,
        aspectRatioFit: 1,
        evidenceFit: 0.1,
        freshness: 0.9,
        brandFit: 0.95,
        metadata: { intentionalReason: "slideshow_cta_layout" },
      });
  }
  return candidates;
}

function stockCandidate(
  result: StockSearchResult,
  slide: TikTokSlideshowStrategy["slides"][number],
): CreativeSourceCandidate {
  const intentTerms = new Set(
    `${slide.message} ${slide.visualIntent}`
      .toLowerCase()
      .match(/[a-z][a-z0-9-]{2,}/g) ?? [],
  );
  const altTerms =
    result.altText.toLowerCase().match(/[a-z][a-z0-9-]{2,}/g) ?? [];
  const overlap = altTerms.filter((term) => intentTerms.has(term)).length;
  const semanticRelevance = Math.min(1, 0.58 + overlap * 0.08);
  const score = scoreStockCandidate({
    semanticRelevance,
    visualQuality: 0.86,
    orientationFit: result.height > result.width ? 1 : 0.55,
    compositionSpace: 0.78,
    brandMoodFit: 0.75,
    subjectClarity: result.altText ? 0.86 : 0.65,
    clichePenalty: /handshake|light bulb|bullseye|rocket|chess/i.test(
      result.altText,
    )
      ? 0.8
      : 0,
  });
  return {
    type: "licensed_stock",
    sourceUrl: result.imageUrl,
    relevance: score.total,
    quality: score.visualQuality,
    formatFit: 0.9,
    aspectRatioFit: score.orientationFit,
    evidenceFit: 0,
    freshness: 1,
    brandFit: score.brandMoodFit,
    metadata: {
      stockResult: result,
      stockScore: score,
      provider: result.provenance.provider,
      providerAssetId: result.provenance.providerAssetId,
      licenceName: result.provenance.licenceName,
      licenceUrl: result.provenance.licenceUrl,
      photographerName: result.provenance.photographerName,
      photographerUrl: result.provenance.photographerUrl,
      providerPageUrl: result.provenance.providerPageUrl,
      width: result.width,
      height: result.height,
      evidenceKinds: [],
      compositionKey: `stock:${result.provenance.providerAssetId}`,
    },
  };
}

export async function loadTikTokSlideSourceCandidates(input: {
  workspaceId: string;
  brandId: string;
  strategy: TikTokSlideshowStrategy;
  sourcePlan?: SlideshowSourcePlan;
  businessType?: string | null;
  stockService?: LicensedStockService;
}) {
  const { data, error } = await createSupabaseAdminClient()
    .from("assets")
    .select(
      "id,workspace_id,brand_id,source,type,mime_type,width,height,approval_status,eligibility_status,is_preferred,do_not_use,subject_tags,source_fingerprint,created_at,metadata",
    )
    .eq("workspace_id", input.workspaceId)
    .eq("brand_id", input.brandId);
  if (error) throw error;
  const assets = (data ?? []) as AssetPolicyRecord[];
  return Promise.all(
    input.strategy.slides.map(async (slide) => {
      const assignment = input.sourcePlan?.slideAssignments[slide.index];
      let stockResults: StockSearchResult[] = [];
      if (assignment?.preferredSourceTypes.includes("licensed_stock")) {
        try {
          const service =
            input.stockService ??
            new LicensedStockService(createSupabaseAdminClient());
          stockResults = await service.searchPhotos(
            stockSearchRequest({
              query: buildStockSearchQuery({
                slideRole: slide.role,
                visualIntent: slide.visualIntent,
                businessCategory: input.businessType ?? undefined,
                mood: input.strategy.visualMode.replaceAll("_", " "),
              }),
              orientation: "portrait",
              pageSize: 8,
            }),
          );
        } catch {
          stockResults = [];
        }
      }
      return [
        ...assets.map((asset) => assetCandidate(asset, slide)),
        ...virtualCandidates(slide),
        ...stockResults.map((result) => stockCandidate(result, slide)),
      ];
    }),
  );
}
