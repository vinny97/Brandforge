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
  if (/website.?capture/.test(origin)) return "approved_website_capture";
  if (asset.type === "SCREENSHOT" || sourceTypeForAsset(asset) === "SCREENSHOT")
    return "uploaded_screenshot";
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
    ],
  });
  const sourceType = creativeSourceTypeForAsset(asset);
  const evidenceFit = [
    "uploaded_screenshot",
    "approved_website_capture",
  ].includes(sourceType)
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
      subjectTags: asset.subject_tags ?? [],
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

export async function loadTikTokSlideSourceCandidates(input: {
  workspaceId: string;
  brandId: string;
  strategy: TikTokSlideshowStrategy;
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
  return input.strategy.slides.map((slide) => [
    ...assets.map((asset) => assetCandidate(asset, slide)),
    ...virtualCandidates(slide),
  ]);
}
