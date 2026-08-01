import {
  resolveCreativeSources,
  type CreativeSourceCandidate,
  type CreativeSourceResolution,
} from "@/lib/creatives/sources";
import { mapTikTokSlideToCreativeStrategy } from "./map-slide-strategy";
import { applyTikTokSlideSourceMixPenalties } from "./source-mix-policy";
import type { TikTokSlideshowStrategy } from "./types";

export type TikTokSlideSourceResolution = {
  slideIndex: number;
  resolution: CreativeSourceResolution;
};

export function resolveTikTokSlideshowSlideSources(input: {
  strategy: TikTokSlideshowStrategy;
  candidatesBySlide: CreativeSourceCandidate[][];
  minimumScore?: number;
  onlySlideIndex?: number;
  existingResolutions?: TikTokSlideSourceResolution[];
}) {
  const completed = [...(input.existingResolutions ?? [])];
  const targets = input.strategy.slides.filter(
    (slide) =>
      input.onlySlideIndex === undefined ||
      slide.index === input.onlySlideIndex,
  );
  for (const slide of targets) {
    const existing = completed.flatMap((item) => {
      if (item.slideIndex === slide.index) return [];
      const selected = item.resolution.selectedSources[0];
      return selected
        ? [
            {
              sourceId: selected.id,
              sourceType: selected.type,
              compositionKey:
                typeof selected.metadata?.compositionKey === "string"
                  ? selected.metadata.compositionKey
                  : undefined,
            },
          ]
        : [];
    });
    const candidates = applyTikTokSlideSourceMixPenalties({
      candidates: input.candidatesBySlide[slide.index] ?? [],
      existing,
      allowRepeatedScreenshots:
        input.strategy.narrativeType === "product_walkthrough",
    });
    const strategy = mapTikTokSlideToCreativeStrategy({
      slideshow: input.strategy,
      slide,
    });
    const resolution = resolveCreativeSources({
      strategy,
      candidates,
      minimumScore: input.minimumScore,
      allowTextOnly: false,
    });
    const next = { slideIndex: slide.index, resolution };
    const previousIndex = completed.findIndex(
      (item) => item.slideIndex === slide.index,
    );
    if (previousIndex >= 0) completed[previousIndex] = next;
    else completed.push(next);
  }
  return completed.sort((a, b) => a.slideIndex - b.slideIndex);
}
