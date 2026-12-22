import { tikTokSlideshowStrategySchema } from "./schema";
import { sourcePolicyForTikTokSlide } from "./slide-source-policy";
import {
  selectBestTikTokSlideshowTemplate,
  type TikTokSlideshowSlideBeat,
} from "./templates";
import type {
  TikTokSlideshowStrategy,
  TikTokSlideshowVisualMode,
  TikTokSlideRole,
} from "./types";

function visualIntentForRole(role: TikTokSlideRole, hint?: string) {
  if (hint && hint.trim().length > 0) return hint.trim();
  if (role === "hook")
    return "An immediate, thumb-stopping cover with one clear focal point.";
  if (role === "demonstration")
    return "A real product or website view that accurately demonstrates the step.";
  if (role === "proof")
    return "A sourced proof visual with the evidence legible and unaltered.";
  if (role === "cta")
    return "A simple closing composition that makes the next action obvious.";
  return "A vertically composed supporting visual that advances this part of the story.";
}

function fitBeatsToCount(
  beats: TikTokSlideshowSlideBeat[],
  targetCount: number,
): TikTokSlideshowSlideBeat[] {
  const clamped = Math.min(8, Math.max(4, targetCount));
  const result = [...beats];
  while (result.length < clamped) {
    const insertIdx = result.length - 1;
    const stepNum = insertIdx;
    result.splice(insertIdx, 0, {
      role: "insight",
      kicker: `0${stepNum}`,
      textPosition: "top",
      promptHint: "Additional practical takeaway that keeps viewers swiping.",
      buildFallbackCopy: ({ objective }) => ({
        message: `Another simple win for ${objective.slice(0, 56)}`,
      }),
    });
  }
  while (result.length > clamped && result.length > 4) {
    result.splice(Math.max(1, result.length - 2), 1);
  }
  return result;
}

export function createTikTokSlideshowStrategy(input: {
  brandName: string;
  objective: string;
  hook?: string;
  angle?: string;
  supportingCopy?: string | null;
  callToAction?: string | null;
  templateId?: string | null;
  visualMode?: TikTokSlideshowVisualMode;
  requestedSlideCount?: number;
  hasProductScreenshots?: boolean;
  hasFounderStory?: boolean;
  hasBeforeAfterEvidence?: boolean;
  hashtags?: string[];
}): TikTokSlideshowStrategy {
  const template = selectBestTikTokSlideshowTemplate({
    templateId: input.templateId,
    objective: input.objective,
    hasProductScreenshots: input.hasProductScreenshots,
    hasFounderStory: input.hasFounderStory,
    hasBeforeAfterEvidence: input.hasBeforeAfterEvidence,
  });

  const slideCount = Math.min(
    8,
    Math.max(4, input.requestedSlideCount ?? template.defaultSlideCount),
  );
  const hook = (
    input.hook?.trim() || `A better way to think about ${input.objective}`
  ).slice(0, 120);
  const visualMode = input.visualMode ?? template.defaultVisualMode;
  const beats = fitBeatsToCount(template.beats, slideCount);

  const slides = beats.map((beat, index) => {
    const policy = sourcePolicyForTikTokSlide(beat.role);
    const sourceRequired =
      beat.role === "proof" || beat.role === "demonstration";
    const copy = beat.buildFallbackCopy({
      brandName: input.brandName,
      objective: input.objective,
      hook,
      supportingCopy: input.supportingCopy,
      callToAction: input.callToAction,
      stepNumber: index + 1,
      totalSlides: beats.length,
    });

    return {
      index,
      role: beat.role,
      kicker: beat.kicker,
      message: copy.message.slice(0, 280),
      ...(copy.supportingCopy
        ? { supportingCopy: copy.supportingCopy.slice(0, 280) }
        : {}),
      visualIntent: visualIntentForRole(beat.role, beat.promptHint),
      preferredSourceTypes: policy.sources,
      creativeFormat: policy.format,
      requiredEvidence: sourceRequired
        ? [
            {
              type:
                beat.role === "proof"
                  ? "verified_result"
                  : "product_interface",
              description:
                beat.role === "proof"
                  ? "Use the brand's real evidence for the stated change."
                  : "Use a real screenshot or capture of the product being described.",
              sourceRequired: true,
            },
          ]
        : [],
      textPosition: beat.textPosition,
      copyConstraints: {
        headlineMaxCharacters: index === 0 ? 72 : 90,
        bodyMaxCharacters: 180,
        maxLines: index === 0 ? 4 : 6,
      },
    };
  });

  const approvalReasons = slides.some((slide) =>
    slide.requiredEvidence.some((evidence) => evidence.sourceRequired),
  )
    ? ["At least one slide depends on real product or proof evidence."]
    : [];

  return tikTokSlideshowStrategySchema.parse({
    version: 1,
    templateId: template.id,
    narrativeType: template.narrativeType,
    visualMode,
    hook,
    angle: (input.angle?.trim() || input.objective).slice(0, 280),
    storytellingReason: `${template.name} (${template.tagline}) gives this idea a clear hook, swipe progression, and closing step for TikTok viewers.`,
    slideCount,
    coverSlideIndex: 0,
    slides,
    caption: {
      title: hook.slice(0, 90),
      description: `${hook} Swipe through for the practical version from ${input.brandName}.`,
      hashtags: (input.hashtags ?? []).slice(0, 30),
    },
    musicMode: "auto",
    requiresApproval: approvalReasons.length > 0,
    approvalReasons,
  });
}
