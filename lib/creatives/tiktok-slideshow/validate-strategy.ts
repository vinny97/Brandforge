import { tikTokSlideshowStrategySchema } from "./schema";
import type { TikTokSlideshowStrategy } from "./types";

export function validateTikTokSlideshowStrategy(
  strategy: TikTokSlideshowStrategy,
) {
  const parsed = tikTokSlideshowStrategySchema.parse(strategy);
  for (const slide of parsed.slides) {
    const requiresSource = slide.requiredEvidence.some(
      (evidence) => evidence.sourceRequired,
    );
    if (
      requiresSource &&
      slide.preferredSourceTypes.every((source) =>
        ["riverflow_supporting_visual", "typography"].includes(source),
      )
    )
      throw new Error(
        `Slide ${slide.index + 1} requires real evidence but has no eligible factual source type.`,
      );
  }
  return parsed;
}
