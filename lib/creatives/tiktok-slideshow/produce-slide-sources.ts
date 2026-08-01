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
}) {
  const admin = createSupabaseAdminClient();
  const { data: settings, error: settingsError } = await admin
    .from("workspace_settings")
    .select("ai_image_primary_provider,ai_image_fallback_provider")
    .eq("workspace_id", input.workspaceId)
    .maybeSingle();
  if (settingsError) throw settingsError;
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
  if (
    (slideRows ?? []).some((row, index) => row.slide_number !== index + 1)
  )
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
  const candidatesBySlide =
    input.candidatesBySlide ??
    (await loadTikTokSlideSourceCandidates({
      workspaceId: input.workspaceId,
      brandId: input.brandId,
      strategy: input.strategy,
    }));
  const resolutions = resolveTikTokSlideshowSlideSources({
    strategy: input.strategy,
    candidatesBySlide,
    minimumScore: input.minimumScore,
    onlySlideIndex: input.onlySlideIndex,
    existingResolutions,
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
