import "server-only";

import { randomUUID } from "node:crypto";

import { renderStructuredVisual } from "@/lib/creatives/structured";
import { persistCreativeStrategy } from "@/lib/creatives/strategy";
import type {
  Brand,
  GeneratedCreativeBrief,
  OutputFormat,
} from "@/lib/domain/types";
import { TemplateStaticCreativeRenderer } from "@/lib/rendering/renderer";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { SupabaseAssetStorage } from "@/lib/storage/supabase";
import type { SlideshowVisualPreferenceOverride } from "@/lib/creatives/settings";
import { generatedCreativeBriefSchema } from "@/lib/domain/schemas";
import { createTikTokSlideshowStrategy } from "./generate-strategy";
import { mapTikTokSlideToCreativeStrategy } from "./map-slide-strategy";
import { persistTikTokSlideshowStrategy } from "./persistence";
import { produceTikTokSlideshowSlideSources } from "./produce-slide-sources";
import { tikTokSlideshowStrategySchema } from "./schema";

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

function slideBrief(input: {
  base: GeneratedCreativeBrief;
  message: string;
  role: string;
  caption: string;
  hashtags: string[];
}): GeneratedCreativeBrief {
  return {
    ...input.base,
    headline: input.message.slice(0, 120),
    supportingCopy: null,
    callToAction:
      input.role === "cta" ? input.base.callToAction : "Swipe to continue",
    caption: input.caption,
    hashtags: input.hashtags,
    visualConcept: `A vertical TikTok slideshow ${input.role} slide`,
    compositionDirection:
      "Vertical 9:16 composition with a clear focal point and generous text-safe space.",
    templateFamily:
      input.role === "hook" ? "bold-headline" : "product-spotlight",
  };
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
  const strategy = createTikTokSlideshowStrategy({
    brandName: input.brand.name,
    objective: input.brief.objective,
    hook: input.brief.headline,
    angle: input.brief.visualConcept,
    requestedSlideCount: 5,
    hasProductScreenshots: (approvedAssets ?? []).some(
      (asset) => asset.type === "SCREENSHOT",
    ),
    hashtags: input.brief.hashtags,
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
    .select("id,slide_number,role,headline,source_asset_id")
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
  const storage = new SupabaseAssetStorage();
  const outputAssetIds: string[] = [];
  for (const slide of slides ?? []) {
    const slideStrategy = strategy.slides[slide.slide_number - 1];
    const brief = slideBrief({
      base: input.brief,
      message: slide.headline || slideStrategy.message,
      role: slide.role || slideStrategy.role,
      caption: strategy.caption.description,
      hashtags: strategy.caption.hashtags,
    });
    const sourceImage = slide.source_asset_id
      ? await downloadAsset({
          assetId: slide.source_asset_id,
          workspaceId: input.workspaceId,
          brandId: input.brand.id,
        })
      : Buffer.from(
          (
            await renderStructuredVisual({
              visual: {
                type: "checklist",
                headline: brief.headline,
                items: [slideStrategy.visualIntent],
                cta: brief.callToAction,
              },
              brand: {
                primaryColour: input.brand.primary_colour,
                accentColour: input.brand.accent_colour,
                backgroundColour: input.brand.dark_background_colour,
                foregroundColour: input.brand.light_background_colour,
              },
              format: "INSTAGRAM_STORY",
            })
          ).bytes,
        );
    const rendered = await new TemplateStaticCreativeRenderer().render({
      brand: input.brand,
      brief,
      sourceImage,
      logo,
      outputFormat: "INSTAGRAM_STORY" satisfies OutputFormat,
      options: {
        templateKey: brief.templateFamily,
        logoVisible: true,
        textAlignment: "left",
        focalPosition: "center",
      },
    });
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
        renderer: "tiktok-slideshow-v1",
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
      .select("id,slide_number,role,headline,source_asset_id")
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
  const brief = slideBrief({
    base: baseBrief,
    message: slide.headline || slideStrategy.message,
    role: slide.role || slideStrategy.role,
    caption: strategy.caption.description,
    hashtags: strategy.caption.hashtags,
  });
  const sourceImage = slide.source_asset_id
    ? await downloadAsset({
        assetId: slide.source_asset_id,
        workspaceId: input.workspaceId,
        brandId: input.brandId,
      })
    : Buffer.from(
        (
          await renderStructuredVisual({
            visual: {
              type: "checklist",
              headline: brief.headline,
              items: [slideStrategy.visualIntent],
              cta: brief.callToAction,
            },
            brand: {
              primaryColour: brand.primary_colour,
              accentColour: brand.accent_colour,
              backgroundColour: brand.dark_background_colour,
              foregroundColour: brand.light_background_colour,
            },
            format: "INSTAGRAM_STORY",
          })
        ).bytes,
      );
  const logo = brand.logo_asset_id
    ? await downloadAsset({
        assetId: brand.logo_asset_id,
        workspaceId: input.workspaceId,
        brandId: input.brandId,
      })
    : undefined;
  const rendered = await new TemplateStaticCreativeRenderer().render({
    brand,
    brief,
    sourceImage,
    logo,
    outputFormat: "INSTAGRAM_STORY",
    options: {
      templateKey: brief.templateFamily,
      logoVisible: true,
      textAlignment: "left",
      focalPosition: "center",
    },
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
      renderer: "tiktok-slideshow-v1",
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
