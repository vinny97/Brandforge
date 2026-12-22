import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  BUILT_IN_STUDIO_TEMPLATES,
  getStudioTemplateBySlug,
  type StudioCategoryId,
  type StudioTemplate,
  type StudioTemplateKind,
} from "./templates";

type StudioTemplateRow = {
  id: string;
  slug: string;
  workspace_id: string | null;
  kind: StudioTemplateKind;
  category: Exclude<StudioCategoryId, "all">;
  name: string;
  short_label: string;
  tagline: string;
  hook_formula: string | null;
  default_platform: string | null;
  preview_media_url: string | null;
  source_reference_url: string | null;
  is_featured: boolean;
  config_json: Record<string, unknown> | null;
};

function kindLabelFor(kind: StudioTemplateKind): string {
  switch (kind) {
    case "VIDEO_OVERLAY":
      return "Video + Text";
    case "STATIC_AD":
      return "Static Ad";
    case "AI_UGC":
      return "AI Creator";
    default:
      return "Slideshow";
  }
}

function hydrateStudioTemplateRow(row: StudioTemplateRow): StudioTemplate | null {
  const builtIn = getStudioTemplateBySlug(row.slug);
  const config = (row.config_json ?? {}) as Record<string, unknown>;

  if (builtIn) {
    return {
      ...builtIn,
      name: row.name || builtIn.name,
      shortLabel: row.short_label || builtIn.shortLabel,
      tagline: row.tagline || builtIn.tagline,
      hookFormula: row.hook_formula || builtIn.hookFormula,
      isFeatured: row.is_featured ?? builtIn.isFeatured,
      previewMediaUrl: row.preview_media_url ?? builtIn.previewMediaUrl,
      sourceReferenceUrl: row.source_reference_url ?? builtIn.sourceReferenceUrl,
      videoOverlay:
        builtIn.videoOverlay && typeof config.reusableBrollUrl === "string"
          ? {
              ...builtIn.videoOverlay,
              reusableBrollUrl: config.reusableBrollUrl,
            }
          : builtIn.videoOverlay,
    };
  }

  // Custom workspace template (e.g. saved from Inspiration)
  const fallbackSlideshow = BUILT_IN_STUDIO_TEMPLATES.find(
    (item) => item.kind === "SLIDESHOW" && item.slideshow,
  );
  const fallbackVideo = BUILT_IN_STUDIO_TEMPLATES.find(
    (item) => item.kind === "VIDEO_OVERLAY" && item.videoOverlay,
  );
  const fallbackStatic = BUILT_IN_STUDIO_TEMPLATES.find(
    (item) => item.kind === "STATIC_AD" && item.staticAd,
  );
  const fallbackUgc = BUILT_IN_STUDIO_TEMPLATES.find(
    (item) => item.kind === "AI_UGC" && item.aiUgc,
  );

  const customHook = row.hook_formula?.trim() || row.tagline || row.name;

  return {
    id: row.id,
    slug: row.slug,
    kind: row.kind,
    kindLabel: kindLabelFor(row.kind),
    category: row.category,
    categoryLabel: row.workspace_id ? "Saved format" : kindLabelFor(row.kind),
    name: row.name,
    shortLabel: row.short_label || row.name.slice(0, 18),
    tagline: row.tagline,
    hookFormula: customHook,
    defaultPlatform:
      row.default_platform === "INSTAGRAM" ? "INSTAGRAM" : "TIKTOK",
    isFeatured: row.is_featured,
    isCustom: Boolean(row.workspace_id),
    previewMediaUrl: row.preview_media_url,
    sourceReferenceUrl: row.source_reference_url,
    slideshow:
      row.kind === "SLIDESHOW" && fallbackSlideshow?.slideshow
        ? {
            ...fallbackSlideshow.slideshow,
            defaultVisualMode:
              typeof config.defaultVisualMode === "string"
                ? (config.defaultVisualMode as typeof fallbackSlideshow.slideshow.defaultVisualMode)
                : fallbackSlideshow.slideshow.defaultVisualMode,
            defaultSlideCount:
              typeof config.defaultSlideCount === "number"
                ? config.defaultSlideCount
                : fallbackSlideshow.slideshow.defaultSlideCount,
            template: {
              ...fallbackSlideshow.slideshow.template,
              id: row.slug,
              name: row.name,
              shortLabel: row.short_label || row.name.slice(0, 18),
              tagline: row.tagline,
              hookFormula: customHook,
              previewHeadline: customHook,
              defaultVisualMode:
                typeof config.defaultVisualMode === "string"
                  ? (config.defaultVisualMode as typeof fallbackSlideshow.slideshow.defaultVisualMode)
                  : fallbackSlideshow.slideshow.defaultVisualMode,
            },
          }
        : undefined,
    videoOverlay:
      row.kind === "VIDEO_OVERLAY" && fallbackVideo?.videoOverlay
        ? {
            ...fallbackVideo.videoOverlay,
            defaultDurationSeconds:
              config.defaultDurationSeconds === 8 ||
              config.defaultDurationSeconds === 10 ||
              config.defaultDurationSeconds === 15 ||
              config.defaultDurationSeconds === 30
                ? config.defaultDurationSeconds
                : fallbackVideo.videoOverlay.defaultDurationSeconds,
            defaultOverlayStyle:
              config.defaultOverlayStyle === "classic_outline" ||
              config.defaultOverlayStyle === "white_box" ||
              config.defaultOverlayStyle === "subtitle_pill"
                ? config.defaultOverlayStyle
                : fallbackVideo.videoOverlay.defaultOverlayStyle,
            sampleOverlayText:
              typeof config.sampleOverlayText === "string"
                ? config.sampleOverlayText
                : customHook,
            brollPrompt:
              typeof config.brollPrompt === "string"
                ? config.brollPrompt
                : fallbackVideo.videoOverlay.brollPrompt,
            reusableBrollUrl:
              typeof config.reusableBrollUrl === "string"
                ? config.reusableBrollUrl
                : row.preview_media_url,
          }
        : undefined,
    staticAd:
      row.kind === "STATIC_AD" && fallbackStatic?.staticAd
        ? {
            ...fallbackStatic.staticAd,
            layoutKey:
              config.layoutKey === "us_vs_them" ||
              config.layoutKey === "product_callouts" ||
              config.layoutKey === "review_card" ||
              config.layoutKey === "bold_offer"
                ? config.layoutKey
                : fallbackStatic.staticAd.layoutKey,
            defaultHeadline: customHook,
            defaultSubheadline: row.tagline,
            defaultBullets:
              Array.isArray(config.staticBullets) && config.staticBullets.length
                ? config.staticBullets.map(String)
                : fallbackStatic.staticAd.defaultBullets,
            defaultCta:
              typeof config.staticCta === "string"
                ? config.staticCta
                : fallbackStatic.staticAd.defaultCta,
          }
        : undefined,
    aiUgc:
      row.kind === "AI_UGC" && fallbackUgc?.aiUgc
        ? {
            ...fallbackUgc.aiUgc,
            defaultDurationSeconds:
              config.defaultDurationSeconds === 8 ||
              config.defaultDurationSeconds === 10 ||
              config.defaultDurationSeconds === 15 ||
              config.defaultDurationSeconds === 30
                ? config.defaultDurationSeconds
                : fallbackUgc.aiUgc.defaultDurationSeconds,
            defaultOverlayStyle:
              config.defaultOverlayStyle === "classic_outline" ||
              config.defaultOverlayStyle === "white_box" ||
              config.defaultOverlayStyle === "subtitle_pill"
                ? config.defaultOverlayStyle
                : fallbackUgc.aiUgc.defaultOverlayStyle,
            sampleScript:
              typeof config.sampleOverlayText === "string"
                ? config.sampleOverlayText
                : customHook,
          }
        : undefined,
  };
}

/**
 * Loads all active global + workspace-specific Studio templates from Supabase,
 * seamlessly merging with and falling back to BUILT_IN_STUDIO_TEMPLATES if the
 * studio_templates table has not been migrated yet.
 */
export async function listStudioTemplatesForWorkspace(
  workspaceId: string,
): Promise<StudioTemplate[]> {
  try {
    const database = createSupabaseAdminClient();
    const { data, error } = await database
      .from("studio_templates")
      .select(
        "id,slug,workspace_id,kind,category,name,short_label,tagline,hook_formula,default_platform,preview_media_url,source_reference_url,is_featured,config_json",
      )
      .eq("is_active", true)
      .or(`workspace_id.is.null,workspace_id.eq.${workspaceId}`)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: false });

    if (error || !data?.length) {
      return BUILT_IN_STUDIO_TEMPLATES;
    }

    const bySlug = new Map<string, StudioTemplate>();
    const customWorkspaceTemplates: StudioTemplate[] = [];

    for (const rawRow of data as unknown as StudioTemplateRow[]) {
      const hydrated = hydrateStudioTemplateRow(rawRow);
      if (!hydrated) continue;
      if (rawRow.workspace_id) {
        customWorkspaceTemplates.push(hydrated);
      } else {
        bySlug.set(hydrated.slug, hydrated);
      }
    }

    const mergedBuiltIns = BUILT_IN_STUDIO_TEMPLATES.map(
      (item) => bySlug.get(item.slug) ?? item,
    );
    const extraGlobal = Array.from(bySlug.values()).filter(
      (item) => !BUILT_IN_STUDIO_TEMPLATES.some((b) => b.slug === item.slug),
    );

    return [...customWorkspaceTemplates, ...extraGlobal, ...mergedBuiltIns];
  } catch {
    return BUILT_IN_STUDIO_TEMPLATES;
  }
}

export async function getStudioTemplateForWorkspace(
  workspaceId: string,
  slug: string,
): Promise<StudioTemplate | undefined> {
  const all = await listStudioTemplatesForWorkspace(workspaceId);
  return getStudioTemplateBySlug(slug, all);
}
