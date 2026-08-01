import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  persistCreativeSourceResolution,
  type CreativeSourceCandidate,
  type CreativeSourceResolution,
} from "@/lib/creatives/sources";
import { generateTikTokSlideAiSource } from "./generate-ai-slide-source";
import {
  resolveTikTokSlideshowSlideSources,
  type TikTokSlideSourceResolution,
} from "./resolve-slide-sources";
import type { TikTokSlideshowStrategy } from "./types";
import { loadTikTokSlideSourceCandidates } from "./source-candidates";
import {
  parseCreativeVisualSettingsRow,
  resolveSlideshowGenerationSettings,
  type SlideshowVisualPreferenceOverride,
} from "@/lib/creatives/settings";
import {
  isAiSupportingImagesEnabled,
  isLicensedStockImagesEnabled,
} from "@/lib/config/features";
import { createSlideshowSourcePlan } from "./source-plan";
import { LicensedStockService } from "@/lib/stock/service";
import type { StockSearchResult } from "@/lib/stock/providers";

function priorResolution(input: {
  slideIndex: number;
  sourceId: string | null;
  sourceType: CreativeSourceCandidate["type"] | null;
  creativeFormat: TikTokSlideshowStrategy["slides"][number]["creativeFormat"];
}): TikTokSlideSourceResolution | undefined {
  if (!input.sourceType) return undefined;
  const candidate: CreativeSourceCandidate = {
    type: input.sourceType,
    id: input.sourceId ?? undefined,
    relevance: 1,
    quality: 1,
    formatFit: 1,
    aspectRatioFit: 1,
    evidenceFit: 1,
    freshness: 1,
    brandFit: 1,
  };
  const resolution: CreativeSourceResolution = {
    selectedSources: [candidate],
    candidates: [candidate],
    rejectedCandidates: [],
    selectedFormat: input.creativeFormat,
    originalRequestedFormat: input.creativeFormat,
    fallbackApplied: false,
    requiresApproval: false,
    requiresUserInput: false,
  };
  return { slideIndex: input.slideIndex, resolution };
}

export async function produceTikTokSlideshowSlideSources(input: {
  workspaceId: string;
  brandId: string;
  projectId: string;
  creativeVersionId: string;
  creativeStrategyId: string;
  strategy: TikTokSlideshowStrategy;
  candidatesBySlide?: CreativeSourceCandidate[][];
  idempotencyKey: string;
  onlySlideIndex?: number;
  minimumScore?: number;
  visualPreferenceOverride?: SlideshowVisualPreferenceOverride;
  slideSourcePreference?:
    | "automatic"
    | "real_asset"
    | "website"
    | "screenshot"
    | "stock"
    | "structured"
    | "ai";
}) {
  const admin = createSupabaseAdminClient();
  const [settingsResult, brandResult, assetsResult, versionResult] =
    await Promise.all([
      admin
        .from("workspace_settings")
        .select(
          "ai_image_primary_provider,ai_image_fallback_provider,slideshow_visual_preference,allow_stock_supporting_images,allow_ai_supporting_images",
        )
        .eq("workspace_id", input.workspaceId)
        .maybeSingle(),
      admin
        .from("brands")
        .select("industry")
        .eq("id", input.brandId)
        .eq("workspace_id", input.workspaceId)
        .single(),
      admin
        .from("assets")
        .select("id,type", { count: "exact" })
        .eq("workspace_id", input.workspaceId)
        .eq("brand_id", input.brandId)
        .eq("approval_status", "APPROVED")
        .eq("eligibility_status", "READY_TO_USE")
        .eq("do_not_use", false),
      admin
        .from("creative_versions")
        .select("multi_slide_config")
        .eq("id", input.creativeVersionId)
        .single(),
    ]);
  const { data: settings, error: settingsError } = settingsResult;
  if (settingsError) throw settingsError;
  if (brandResult.error) throw brandResult.error;
  if (assetsResult.error) throw assetsResult.error;
  if (versionResult.error) throw versionResult.error;
  const workspaceVisualSettings = parseCreativeVisualSettingsRow(settings);
  const resolvedVisualSettings = resolveSlideshowGenerationSettings({
    workspace: workspaceVisualSettings,
    override: input.visualPreferenceOverride,
  });
  resolvedVisualSettings.stockAllowed =
    resolvedVisualSettings.stockAllowed && isLicensedStockImagesEnabled();
  resolvedVisualSettings.aiAllowed =
    resolvedVisualSettings.aiAllowed && isAiSupportingImagesEnabled();
  const approvedAssets = assetsResult.data ?? [];
  const sourcePlan = createSlideshowSourcePlan({
    strategy: input.strategy,
    effectivePreference: resolvedVisualSettings.effectivePreference,
    stockAllowed: resolvedVisualSettings.stockAllowed,
    aiAllowed: resolvedVisualSettings.aiAllowed,
    approvedRealAssetCount: assetsResult.count ?? approvedAssets.length,
    screenshotAvailable: approvedAssets.some(
      (asset) => asset.type === "SCREENSHOT",
    ),
  });
  const previousMultiSlideConfig =
    versionResult.data.multi_slide_config &&
    typeof versionResult.data.multi_slide_config === "object"
      ? versionResult.data.multi_slide_config
      : {};
  const { error: planPersistenceError } = await admin
    .from("creative_versions")
    .update({
      slideshow_generation_settings: resolvedVisualSettings,
      slideshow_source_plan: sourcePlan,
      multi_slide_config: {
        ...previousMultiSlideConfig,
        visualGenerationSettings: resolvedVisualSettings,
        sourcePlan,
      },
    })
    .eq("id", input.creativeVersionId);
  if (planPersistenceError) throw planPersistenceError;
  const { data: slideRows, error: slidesError } = await admin
    .from("carousel_slides")
    .select("id,slide_number,source_asset_id,selected_source_type,metadata")
    .eq("creative_version_id", input.creativeVersionId)
    .order("slide_number");
  if (slidesError) throw slidesError;
  if ((slideRows ?? []).length !== input.strategy.slideCount)
    throw new Error(
      "The persisted slideshow slides do not match the approved strategy.",
    );
  if ((slideRows ?? []).some((row, index) => row.slide_number !== index + 1))
    throw new Error(
      "The persisted slideshow slide order is incomplete or invalid.",
    );
  const existingResolutions = (slideRows ?? []).flatMap((row) => {
    const slideIndex = row.slide_number - 1;
    if (slideIndex === input.onlySlideIndex) return [];
    const slide = input.strategy.slides[slideIndex];
    if (!slide) return [];
    const resolution = priorResolution({
      slideIndex,
      sourceId: row.source_asset_id,
      sourceType: row.selected_source_type,
      creativeFormat: slide.creativeFormat,
    });
    return resolution ? [resolution] : [];
  });
  let candidatesBySlide =
    input.candidatesBySlide ??
    (await loadTikTokSlideSourceCandidates({
      workspaceId: input.workspaceId,
      brandId: input.brandId,
      strategy: input.strategy,
      sourcePlan,
      businessType: brandResult.data.industry,
    }));
  if (
    input.onlySlideIndex !== undefined &&
    input.slideSourcePreference &&
    input.slideSourcePreference !== "automatic"
  ) {
    const acceptedTypes: Record<
      Exclude<NonNullable<typeof input.slideSourcePreference>, "automatic">,
      CreativeSourceCandidate["type"][]
    > = {
      real_asset: [
        "brand_asset",
        "customer_upload",
        "approved_website_asset",
        "website_capture",
        "product_screenshot",
        "asset_variation",
      ],
      website: ["approved_website_asset", "website_capture"],
      screenshot: ["product_screenshot"],
      stock: ["licensed_stock"],
      structured: ["structured_visual", "typography"],
      ai: ["ai_supporting_visual"],
    };
    const accepted = acceptedTypes[input.slideSourcePreference];
    candidatesBySlide = candidatesBySlide.map((candidates, slideIndex) =>
      slideIndex === input.onlySlideIndex
        ? candidates.filter((candidate) => accepted.includes(candidate.type))
        : candidates,
    );
  }
  const resolutions = resolveTikTokSlideshowSlideSources({
    strategy: input.strategy,
    candidatesBySlide,
    minimumScore: input.minimumScore,
    onlySlideIndex: input.onlySlideIndex,
    existingResolutions,
    visualSettings: resolvedVisualSettings,
    sourcePlan,
    businessType: brandResult.data.industry,
  });
  const targets = resolutions.filter(
    (item) =>
      input.onlySlideIndex === undefined ||
      item.slideIndex === input.onlySlideIndex,
  );
  for (const item of targets) {
    const slide = input.strategy.slides[item.slideIndex];
    const row = slideRows![item.slideIndex];
    const selected = item.resolution.selectedSources[0];
    if (!selected) {
      await admin
        .from("carousel_slides")
        .update({ status: "failed" })
        .eq("id", row.id);
      throw new Error(
        `Slide ${item.slideIndex + 1} needs an approved source before it can be rendered.`,
      );
    }
    let selectedSourceId = selected.id ?? null;
    let generationId: string | undefined;
    let provider: string | undefined;
    let providerModel: string | undefined;
    if (selected.type === "ai_supporting_visual") {
      const generated = await generateTikTokSlideAiSource({
        workspaceId: input.workspaceId,
        brandId: input.brandId,
        projectId: input.projectId,
        creativeStrategyId: input.creativeStrategyId,
        slide,
        idempotencyKey: `${input.idempotencyKey}:slide:${item.slideIndex}`,
        primaryProvider:
          settings?.ai_image_primary_provider === "openai"
            ? "openai"
            : "riverflow",
        fallbackProvider:
          settings?.ai_image_fallback_provider === "riverflow"
            ? "riverflow"
            : settings?.ai_image_fallback_provider === "openai"
              ? "openai"
              : undefined,
      });
      selectedSourceId = generated.assetId;
      generationId = generated.generationId;
      provider = generated.provider;
      providerModel = generated.providerModel;
    }
    if (selected.type === "licensed_stock") {
      const stockResult = selected.metadata?.stockResult as
        | StockSearchResult
        | undefined;
      if (stockResult) {
        const imported = await new LicensedStockService(admin).importForUse(
          stockResult,
          {
            workspaceId: input.workspaceId,
            brandId: input.brandId,
            slideshowId: input.creativeVersionId,
            slideshowSlideId: row.id,
            intendedUsage:
              slide.role === "hook"
                ? "hook"
                : slide.role === "problem" || slide.role === "agitation"
                  ? "conceptual_support"
                  : "educational_support",
          },
        );
        selectedSourceId = imported.assetId;
        provider = stockResult.provenance.provider;
        providerModel = stockResult.provenance.licenceName;
      } else if (selected.id) {
        const stockAssetId = selected.metadata?.stockAssetId;
        if (typeof stockAssetId !== "string")
          throw new Error(
            "The stored licensed image is missing its usage record.",
          );
        await new LicensedStockService(admin).registerExistingUse(
          stockAssetId,
          {
            workspaceId: input.workspaceId,
            brandId: input.brandId,
            slideshowId: input.creativeVersionId,
            slideshowSlideId: row.id,
            intendedUsage:
              slide.role === "hook" ? "hook" : "educational_support",
          },
        );
        provider = String(selected.metadata?.provider ?? "licensed_stock");
        providerModel = String(
          selected.metadata?.licenceName ?? "stored_licence",
        );
      } else {
        throw new Error(
          "The selected licensed image is missing its provenance.",
        );
      }
    }
    const previousMetadata =
      row.metadata && typeof row.metadata === "object" ? row.metadata : {};
    const { error: updateError } = await admin
      .from("carousel_slides")
      .update({
        selected_source_type: selected.type,
        source_asset_id: selectedSourceId,
        source_generation_id: generationId ?? null,
        status: "source_ready",
        metadata: {
          ...previousMetadata,
          sourceResolution: {
            selectedFormat: item.resolution.selectedFormat,
            fallbackApplied: item.resolution.fallbackApplied,
            requiresApproval: item.resolution.requiresApproval,
          },
          provider: provider ?? null,
          providerModel: providerModel ?? null,
          visualGenerationSettings: resolvedVisualSettings,
          sourcePlanAssignment: sourcePlan.slideAssignments[item.slideIndex],
        },
      })
      .eq("id", row.id);
    if (updateError) throw updateError;
    await persistCreativeSourceResolution({
      workspaceId: input.workspaceId,
      brandId: input.brandId,
      creativeStrategyId: input.creativeStrategyId,
      slideshowId: input.creativeVersionId,
      slideshowSlideId: row.id,
      selectedSourceId,
      provider,
      providerModel,
      generationId,
      resolution: item.resolution,
      metadata: {
        projectId: input.projectId,
        creativeVersionId: input.creativeVersionId,
        slideIndex: item.slideIndex,
        narrativeType: input.strategy.narrativeType,
        workspaceVisualPreference:
          workspaceVisualSettings.slideshowVisualPreference,
        slideshowOverride:
          input.visualPreferenceOverride ?? "workspace_default",
        effectiveVisualPreference: resolvedVisualSettings.effectivePreference,
        stockAllowed: resolvedVisualSettings.stockAllowed,
        aiAllowed: resolvedVisualSettings.aiAllowed,
        evidenceOverride:
          sourcePlan.slideAssignments[item.slideIndex]?.evidenceRequired ??
          false,
      },
      visualSettings: {
        workspacePreference: workspaceVisualSettings.slideshowVisualPreference,
        slideshowOverride:
          input.visualPreferenceOverride ?? "workspace_default",
        effectivePreference: resolvedVisualSettings.effectivePreference,
        stockAllowed: resolvedVisualSettings.stockAllowed,
        aiAllowed: resolvedVisualSettings.aiAllowed,
        evidenceOverride:
          sourcePlan.slideAssignments[item.slideIndex]?.evidenceRequired ??
          false,
      },
    });
  }
  return resolutions;
}

export async function regenerateTikTokSlideshowSlideSource(
  input: Parameters<typeof produceTikTokSlideshowSlideSources>[0] & {
    slideIndex: number;
  },
) {
  return produceTikTokSlideshowSlideSources({
    ...input,
    onlySlideIndex: input.slideIndex,
  });
}
