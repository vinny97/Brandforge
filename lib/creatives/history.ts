import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { CreativeFormat } from "./strategy";

export type CreativeHistoryRecord = {
  platform: string;
  platformOutputFormat: string;
  creativeFormat: CreativeFormat;
  narrativeType?: string | null;
  templateFamily?: string | null;
  visualMode?: string | null;
  primaryAssetId?: string | null;
  assetIds: string[];
  visualSubject?: string | null;
  contentPillar?: string | null;
  hookStyle?: string | null;
  ctaType?: string | null;
  usesAiVisual: boolean;
  usesScreenshot: boolean;
  usesWebsiteCapture: boolean;
  usesStructuredVisual: boolean;
  slideCount?: number | null;
  slideSourceMix?: unknown;
};

export async function getRecentCreativeHistory(input: {
  workspaceId: string;
  brandId: string;
  days?: number;
  limit?: number;
}): Promise<CreativeHistoryRecord[]> {
  const since = new Date();
  since.setUTCDate(since.getUTCDate() - Math.max(1, input.days ?? 60));
  const { data, error } = await createSupabaseAdminClient()
    .from("creative_history")
    .select(
      "platform,platform_output_format,creative_format,narrative_type,template_family,visual_mode,primary_asset_id,asset_ids,visual_subject,content_pillar,hook_style,cta_type,uses_ai_visual,uses_screenshot,uses_website_capture,uses_structured_visual,slide_count,slide_source_mix",
    )
    .eq("workspace_id", input.workspaceId)
    .eq("brand_id", input.brandId)
    .gte("created_at", since.toISOString())
    .order("created_at", { ascending: false })
    .limit(Math.min(200, Math.max(1, input.limit ?? 60)));
  if (error) throw error;
  return (data ?? []).map((record) => ({
    platform: record.platform,
    platformOutputFormat: record.platform_output_format,
    creativeFormat: record.creative_format as CreativeFormat,
    narrativeType: record.narrative_type,
    templateFamily: record.template_family,
    visualMode: record.visual_mode,
    primaryAssetId: record.primary_asset_id,
    assetIds: Array.isArray(record.asset_ids)
      ? record.asset_ids.filter((id): id is string => typeof id === "string")
      : [],
    visualSubject: record.visual_subject,
    contentPillar: record.content_pillar,
    hookStyle: record.hook_style,
    ctaType: record.cta_type,
    usesAiVisual: record.uses_ai_visual,
    usesScreenshot: record.uses_screenshot,
    usesWebsiteCapture: record.uses_website_capture,
    usesStructuredVisual: record.uses_structured_visual,
    slideCount: record.slide_count,
    slideSourceMix: record.slide_source_mix,
  }));
}

export async function persistCreativeHistory(input: {
  workspaceId: string;
  brandId: string;
  campaignId?: string | null;
  weeklyPlanId?: string | null;
  postId: string;
  record: CreativeHistoryRecord;
  publishedAt?: string | null;
}) {
  const { error } = await createSupabaseAdminClient()
    .from("creative_history")
    .upsert(
      {
        workspace_id: input.workspaceId,
        brand_id: input.brandId,
        campaign_id: input.campaignId ?? null,
        weekly_plan_id: input.weeklyPlanId ?? null,
        post_id: input.postId,
        platform: input.record.platform,
        platform_output_format: input.record.platformOutputFormat,
        creative_format: input.record.creativeFormat,
        narrative_type: input.record.narrativeType ?? null,
        template_family: input.record.templateFamily ?? null,
        visual_mode: input.record.visualMode ?? null,
        primary_asset_id: input.record.primaryAssetId ?? null,
        asset_ids: input.record.assetIds,
        visual_subject: input.record.visualSubject ?? null,
        content_pillar: input.record.contentPillar ?? null,
        hook_style: input.record.hookStyle ?? null,
        cta_type: input.record.ctaType ?? null,
        uses_ai_visual: input.record.usesAiVisual,
        uses_screenshot: input.record.usesScreenshot,
        uses_website_capture: input.record.usesWebsiteCapture,
        uses_structured_visual: input.record.usesStructuredVisual,
        slide_count: input.record.slideCount ?? null,
        slide_source_mix: input.record.slideSourceMix ?? null,
        published_at: input.publishedAt ?? null,
      },
      { onConflict: "post_id" },
    );
  if (error) throw error;
}
