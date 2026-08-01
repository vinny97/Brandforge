import { tikTokSlideshowStrategySchema } from "./schema";
import {
  defaultTikTokSlideshowSlideCounts,
  rolesForTikTokNarrative,
  selectInitialTikTokNarrative,
} from "./narrative-policy";
import { sourcePolicyForTikTokSlide } from "./slide-source-policy";
import type {
  TikTokSlideshowStrategy,
  TikTokSlideshowVisualMode,
  TikTokSlideRole,
} from "./types";

function messageForRole(input: {
  role: TikTokSlideRole;
  hook: string;
  objective: string;
  brandName: string;
  index: number;
}) {
  if (input.role === "hook") return input.hook;
  if (input.role === "problem") return `The problem behind ${input.objective}`;
  if (input.role === "agitation") return "Why the usual approach gets stuck";
  if (input.role === "insight")
    return `What to notice next, part ${input.index}`;
  if (input.role === "solution")
    return `A clearer way to approach ${input.objective}`;
  if (input.role === "demonstration")
    return `See how ${input.brandName} approaches it`;
  if (input.role === "proof")
    return "Show the verified change with its real source";
  return "Save this and take the next step";
}

function visualIntentForRole(role: TikTokSlideRole) {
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

export function createTikTokSlideshowStrategy(input: {
  brandName: string;
  objective: string;
  hook?: string;
  angle?: string;
  visualMode?: TikTokSlideshowVisualMode;
  requestedSlideCount?: number;
  hasProductScreenshots?: boolean;
  hasFounderStory?: boolean;
  hasBeforeAfterEvidence?: boolean;
  hashtags?: string[];
}): TikTokSlideshowStrategy {
  const narrativeType = selectInitialTikTokNarrative(input);
  const slideCount = Math.min(
    8,
    Math.max(
      4,
      input.requestedSlideCount ??
        defaultTikTokSlideshowSlideCounts[narrativeType],
    ),
  );
  const hook =
    input.hook?.trim() || `A better way to think about ${input.objective}`;
  const slides = rolesForTikTokNarrative(narrativeType, slideCount).map(
    (role, index) => {
      const policy = sourcePolicyForTikTokSlide(role);
      const sourceRequired = role === "proof" || role === "demonstration";
      return {
        index,
        role,
        message: messageForRole({
          role,
          hook,
          objective: input.objective,
          brandName: input.brandName,
          index,
        }),
        visualIntent: visualIntentForRole(role),
        preferredSourceTypes: policy.sources,
        creativeFormat: policy.format,
        requiredEvidence: sourceRequired
          ? [
              {
                type:
                  role === "proof" ? "verified_result" : "product_interface",
                description:
                  role === "proof"
                    ? "Use the brand's real evidence for the stated change."
                    : "Use a real screenshot or capture of the product being described.",
                sourceRequired: true,
              },
            ]
          : [],
        textPosition: index === 0 ? ("middle" as const) : ("top" as const),
        copyConstraints: {
          headlineMaxCharacters: index === 0 ? 72 : 90,
          bodyMaxCharacters: 180,
          maxLines: index === 0 ? 4 : 6,
        },
      };
    },
  );
  const approvalReasons = slides.some((slide) =>
    slide.requiredEvidence.some((evidence) => evidence.sourceRequired),
  )
    ? ["At least one slide depends on real product or proof evidence."]
    : [];
  return tikTokSlideshowStrategySchema.parse({
    version: 1,
    narrativeType,
    visualMode: input.visualMode ?? "branded_editorial",
    hook,
    angle: input.angle?.trim() || input.objective,
    storytellingReason: `${narrativeType.replaceAll("_", " ")} gives this idea a clear beginning, progression and next step for TikTok viewers.`,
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
