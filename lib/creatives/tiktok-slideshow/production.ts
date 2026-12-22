import "server-only";

import { randomUUID } from "node:crypto";

import { persistCreativeStrategy } from "@/lib/creatives/strategy";
import type { Brand, GeneratedCreativeBrief } from "@/lib/domain/types";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { SupabaseAssetStorage } from "@/lib/storage/supabase";
import type { SlideshowVisualPreferenceOverride } from "@/lib/creatives/settings";
import { generatedCreativeBriefSchema } from "@/lib/domain/schemas";
import { createTikTokSlideshowStrategy } from "./generate-strategy";
import { mapTikTokSlideToCreativeStrategy } from "./map-slide-strategy";
import { persistTikTokSlideshowStrategy } from "./persistence";
import { produceTikTokSlideshowSlideSources } from "./produce-slide-sources";
import { tikTokSlideshowStrategySchema } from "./schema";
import { enrichTikTokSlideshowWithAiCopy } from "./slide-copywriter";
import {
  renderTikTokSlideshowBatch,
  renderTikTokSlideshowSlide,
} from "./slide-renderer";
import type { TikTokSlideRole, TikTokSlideshowVisualMode } from "./types";

async function downloadAsset(input: {
  assetId: string;
  workspaceId: string;
  brandId: string;
}) {
  const database = createSupabaseAdminClient();
  const { data: asset, error } = await database
    .from("assets")
    .select("storage_bucket,storage_path")
    .eq("id", input.assetId)
    .eq("workspace_id", input.workspaceId)
    .eq("brand_id", input.brandId)
    .single();
  if (error) throw error;
  const { data, error: downloadError } = await database.storage
    .from(asset.storage_bucket)
    .download(asset.storage_path);
  if (downloadError || !data)
    throw new Error("A selected slideshow source could not be downloaded.");
  return Buffer.from(await data.arrayBuffer());
}

export async function produceInitialTikTokSlideshow(input: {
  workspaceId: string;
  brand: Brand;
  projectId: string;
  creativeVersionId: string;
  creativeStrategyId?: string;
  brief: GeneratedCreativeBrief;
  userId: string;
  idempotencyKey: string;
  visualPreferenceOverride?: SlideshowVisualPreferenceOverride;
  templateId?: string | null;
  visualMode?: TikTokSlideshowVisualMode;
  requestedSlideCount?: number;
}) {
  const database = createSupabaseAdminClient();
  const { data: approvedAssets, error: assetsError } = await database
    .from("assets")
    .select("id,type")
    .eq("workspace_id", input.workspaceId)
    .eq("brand_id", input.brand.id)
    .eq("approval_status", "APPROVED")
    .eq("eligibility_status", "READY_TO_USE")
    .eq("do_not_use", false);
  if (assetsError) throw assetsError;
  const baseStrategy = createTikTokSlideshowStrategy({
    brandName: input.brand.name,
    objective: input.brief.objective,
    hook: input.brief.headline,
    angle: input.brief.visualConcept,
    supportingCopy: input.brief.supportingCopy,
    callToAction: input.brief.callToAction,
    templateId: input.templateId,
    visualMode: input.visualMode,
    requestedSlideCount: input.requestedSlideCount,
    hasProductScreenshots: (approvedAssets ?? []).some(
      (asset) => asset.type === "SCREENSHOT",
    ),
    hashtags: input.brief.hashtags,
  });
  const { strategy } = await enrichTikTokSlideshowWithAiCopy({
    strategy: baseStrategy,
    brandName: input.brand.name,
    brandDescription: input.brand.short_description,
    brandVoice: input.brand.brand_voice,
    objective: input.brief.objective,
    offer: input.brief.supportingCopy,
    callToAction: input.brief.callToAction,
  });
  await persistTikTokSlideshowStrategy({
    creativeVersionId: input.creativeVersionId,
    strategy,
  });
  const persistedStrategyId =
    input.creativeStrategyId ??
    (
      await persistCreativeStrategy({
        workspaceId: input.workspaceId,
        brandId: input.brand.id,
        projectId: input.projectId,
        strategy: mapTikTokSlideToCreativeStrategy({
          slideshow: strategy,
          slide: strategy.slides[0],
        }),
        status: "GENERATED",
      })
    ).id;
  await produceTikTokSlideshowSlideSources({
    workspaceId: input.workspaceId,
    brandId: input.brand.id,
    projectId: input.projectId,
    creativeVersionId: input.creativeVersionId,
    creativeStrategyId: persistedStrategyId,
    strategy,
    idempotencyKey: input.idempotencyKey,
    visualPreferenceOverride: input.visualPreferenceOverride,
    userId: input.userId,
  });
  const { data: slides, error: slidesError } = await database
    .from("carousel_slides")
    .select("id,slide_number,role,headline,source_asset_id,text_position")
    .eq("creative_version_id", input.creativeVersionId)
    .order("slide_number", { ascending: true });
  if (slidesError) throw slidesError;
  if ((slides ?? []).length !== strategy.slideCount)
    throw new Error("The slideshow source plan is incomplete.");
  const logo = input.brand.logo_asset_id
    ? await downloadAsset({
        assetId: input.brand.logo_asset_id,
        workspaceId: input.workspaceId,
        brandId: input.brand.id,
      })
    : undefined;
  const slideRows = slides ?? [];
  const sourceImages = await Promise.all(
    slideRows.map((slide) =>
      slide.source_asset_id
        ? downloadAsset({
            assetId: slide.source_asset_id,
            workspaceId: input.workspaceId,
            brandId: input.brand.id,
          })
        : Promise.resolve(null),
    ),
  );
  const renderedSlides = await renderTikTokSlideshowBatch(
    slideRows.map((slide, idx) => {
      const slideStrategy = strategy.slides[slide.slide_number - 1];
      return {
        visualMode: strategy.visualMode,
        role: (slide.role || slideStrategy.role) as TikTokSlideRole,
        slideNumber: slide.slide_number,
        totalSlides: strategy.slideCount,
        kicker: slideStrategy.kicker,
        headline: slide.headline || slideStrategy.message,
        supportingCopy: slideStrategy.supportingCopy,
        callToAction: input.brief.callToAction,
        textPosition:
          (slide.text_position as "top" | "middle" | "bottom" | null) ??
          slideStrategy.textPosition,
        brandName: input.brand.name,
        colors: {
          primary: input.brand.primary_colour,
          accent: input.brand.accent_colour,
          dark: input.brand.dark_background_colour,
          light: input.brand.light_background_colour,
        },
        sourceImage: sourceImages[idx] ?? null,
        logo,
      };
    }),
  );
  const storage = new SupabaseAssetStorage();
  const outputAssetIds: string[] = [];
  for (let idx = 0; idx < slideRows.length; idx += 1) {
    const slide = slideRows[idx]!;
    const rendered = renderedSlides[idx]!;
    const assetId = randomUUID();
    const uploaded = await storage.upload({
      workspaceId: input.workspaceId,
      projectId: input.projectId,
      assetId,
      kind: "final",
      bytes: Buffer.from(rendered.bytes),
      mimeType: rendered.mimeType,
      fileName: ".png",
    });
    const { error: assetError } = await database.from("assets").insert({
      id: assetId,
      workspace_id: input.workspaceId,
      brand_id: input.brand.id,
      type: "FINAL_CREATIVE",
      source: "RENDERED",
      storage_bucket: uploaded.bucket,
      storage_path: uploaded.path,
      mime_type: rendered.mimeType,
      width: rendered.width,
      height: rendered.height,
      file_size_bytes: rendered.bytes.byteLength,
      metadata: {
        renderer: "tiktok-slideshow-v2",
        renderEngine: rendered.engine,
        templateId: strategy.templateId ?? null,
        visualMode: strategy.visualMode,
        slideshowSlide: slide.slide_number,
        sourceAssetId: slide.source_asset_id,
      },
    });
    if (assetError) throw assetError;
    const { error: slideUpdateError } = await database
      .from("carousel_slides")
      .update({ rendered_asset_id: assetId, status: "rendered" })
      .eq("id", slide.id);
    if (slideUpdateError) throw slideUpdateError;
    outputAssetIds.push(assetId);
  }
  const { error: versionUpdateError } = await database
    .from("creative_versions")
    .update({
      final_asset_id: outputAssetIds[0],
      output_asset_ids: outputAssetIds,
    })
    .eq("id", input.creativeVersionId)
    .eq("project_id", input.projectId);
  if (versionUpdateError) throw versionUpdateError;
  return { strategy, outputAssetIds };
}

export async function rerenderTikTokSlideshowSlide(input: {
  workspaceId: string;
  brandId: string;
  projectId: string;
  creativeVersionId: string;
  slideNumber: number;
}) {
  const database = createSupabaseAdminClient();
  const [brandResult, versionResult, slideResult] = await Promise.all([
    database
      .from("brands")
      .select("*")
      .eq("id", input.brandId)
      .eq("workspace_id", input.workspaceId)
      .single(),
    database
      .from("creative_versions")
      .select("creative_brief,multi_slide_config")
      .eq("id", input.creativeVersionId)
      .eq("project_id", input.projectId)
      .single(),
    database
      .from("carousel_slides")
      .select("id,slide_number,role,headline,source_asset_id,text_position")
      .eq("creative_version_id", input.creativeVersionId)
      .eq("slide_number", input.slideNumber)
      .single(),
  ]);
  if (brandResult.error) throw brandResult.error;
  if (versionResult.error) throw versionResult.error;
  if (slideResult.error) throw slideResult.error;
  const brand = brandResult.data as Brand;
  const baseBrief = generatedCreativeBriefSchema.parse(
    versionResult.data.creative_brief,
  );
  const config = versionResult.data.multi_slide_config as Record<
    string,
    unknown
  >;
  const strategy = tikTokSlideshowStrategySchema.parse(config.strategy);
  const slide = slideResult.data;
  const slideStrategy = strategy.slides[slide.slide_number - 1];
  const sourceImage = slide.source_asset_id
    ? await downloadAsset({
        assetId: slide.source_asset_id,
        workspaceId: input.workspaceId,
        brandId: input.brandId,
      })
    : null;
  const logo = brand.logo_asset_id
    ? await downloadAsset({
        assetId: brand.logo_asset_id,
        workspaceId: input.workspaceId,
        brandId: input.brandId,
      })
    : undefined;
  const rendered = await renderTikTokSlideshowSlide({
    visualMode: strategy.visualMode,
    role: (slide.role || slideStrategy.role) as TikTokSlideRole,
    slideNumber: slide.slide_number,
    totalSlides: strategy.slideCount,
    kicker: slideStrategy.kicker,
    headline: slide.headline || slideStrategy.message,
    supportingCopy: slideStrategy.supportingCopy,
    callToAction: baseBrief.callToAction,
    textPosition:
      (slide.text_position as "top" | "middle" | "bottom" | null) ??
      slideStrategy.textPosition,
    brandName: brand.name,
    colors: {
      primary: brand.primary_colour,
      accent: brand.accent_colour,
      dark: brand.dark_background_colour,
      light: brand.light_background_colour,
    },
    sourceImage,
    logo,
  });
  const assetId = randomUUID();
  const uploaded = await new SupabaseAssetStorage().upload({
    workspaceId: input.workspaceId,
    projectId: input.projectId,
    assetId,
    kind: "final",
    bytes: Buffer.from(rendered.bytes),
    mimeType: rendered.mimeType,
    fileName: ".png",
  });
  const assetInsert = await database.from("assets").insert({
    id: assetId,
    workspace_id: input.workspaceId,
    brand_id: input.brandId,
    type: "FINAL_CREATIVE",
    source: "RENDERED",
    storage_bucket: uploaded.bucket,
    storage_path: uploaded.path,
    mime_type: rendered.mimeType,
    width: rendered.width,
    height: rendered.height,
    file_size_bytes: rendered.bytes.byteLength,
    metadata: {
      renderer: "tiktok-slideshow-v2",
      templateId: strategy.templateId ?? null,
      visualMode: strategy.visualMode,
      slideshowSlide: slide.slide_number,
      sourceAssetId: slide.source_asset_id,
      replacement: true,
    },
  });
  if (assetInsert.error) throw assetInsert.error;
  const slideUpdate = await database
    .from("carousel_slides")
    .update({ rendered_asset_id: assetId, status: "rendered" })
    .eq("id", slide.id);
  if (slideUpdate.error) throw slideUpdate.error;
  const { data: allSlides, error: allSlidesError } = await database
    .from("carousel_slides")
    .select("slide_number,rendered_asset_id")
    .eq("creative_version_id", input.creativeVersionId)
    .order("slide_number", { ascending: true });
  if (allSlidesError) throw allSlidesError;
  const outputAssetIds = (allSlides ?? []).flatMap((row) =>
    row.rendered_asset_id ? [row.rendered_asset_id] : [],
  );
  if (outputAssetIds.length !== strategy.slideCount)
    throw new Error("The slideshow render set is incomplete.");
  const versionUpdate = await database
    .from("creative_versions")
    .update({
      final_asset_id: outputAssetIds[0],
      output_asset_ids: outputAssetIds,
    })
    .eq("id", input.creativeVersionId)
    .eq("project_id", input.projectId);
  if (versionUpdate.error) throw versionUpdate.error;
  return { assetId };
}
