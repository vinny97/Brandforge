import "server-only";

import { z } from "zod";
import { completeStructuredJson } from "@/lib/ai/structured-completion";
import { getTikTokSlideshowTemplate } from "./templates";
import { tikTokSlideshowStrategySchema } from "./schema";
import type { TikTokSlideshowStrategy } from "./types";

const slideCopyItemSchema = z.object({
  index: z.number().int().min(0).max(7),
  kicker: z.string().trim().min(1).max(32).optional(),
  message: z.string().trim().min(3).max(120),
  supportingCopy: z.string().trim().max(180).optional().nullable(),
});

export const tikTokSlideshowCopySchema = z.object({
  slides: z.array(slideCopyItemSchema).min(4).max(8),
  captionTitle: z.string().trim().min(1).max(90).optional(),
  captionDescription: z.string().trim().min(10).max(1200),
  hashtags: z.array(z.string().trim().min(1).max(40)).max(12).optional(),
});

export type TikTokSlideshowCopyResult = z.infer<
  typeof tikTokSlideshowCopySchema
>;

const SYSTEM_PROMPT = [
  "You are an expert TikTok Photo Mode slideshow writer who creates high-retention, organic-feeling swipeable decks for real small businesses and SaaS brands.",
  "Write like a sharp human creator, NOT a corporate marketer.",
  "Rules:",
  "- Slide 0 (hook) must stop the scroll in under 10 words with curiosity, specificity, or a relatable truth.",
  "- Each middle slide must deliver ONE crisp, scannable idea (max 12–16 words in `message`, optional short `supportingCopy` under 20 words).",
  "- The final slide (cta) must feel natural and low-pressure (e.g. save, try, visit, comment).",
  "- Never use em-dashes, buzzwords ('elevate', 'unlock', 'game-changer', 'seamless'), or exclamation-mark spam.",
  "- Never invent prices, discounts, percentages, customer counts, testimonials, or unverified claims not present in the supplied brand context.",
  "- Keep kickers ultra-short (1–3 words, e.g. '01', 'THE MYTH', 'POV', 'STEP 2', 'BEFORE', 'AFTER').",
  "- Return valid JSON matching the exact schema with the exact same number of slides and indices.",
].join("\n");

/**
 * Uses BrandForge's configured LLM (OpenRouter / Vertex Gemini / OpenAI) to
 * write tailored, creator-style copy for every slide in a TikTok slideshow.
 * Safely returns the original strategy unchanged if no LLM is configured or on error.
 */
export async function enrichTikTokSlideshowWithAiCopy(input: {
  strategy: TikTokSlideshowStrategy;
  brandName: string;
  brandDescription?: string | null;
  brandVoice?: string | null;
  objective: string;
  offer?: string | null;
  callToAction?: string | null;
}): Promise<{
  strategy: TikTokSlideshowStrategy;
  enriched: boolean;
  provider?: string;
  model?: string;
}> {
  const template = getTikTokSlideshowTemplate(input.strategy.templateId);

  try {
    const completion = await completeStructuredJson({
      schema: tikTokSlideshowCopySchema,
      schemaName: "tiktok_slideshow_copy",
      system: SYSTEM_PROMPT,
      user: {
        brand: {
          name: input.brandName,
          description: input.brandDescription ?? "",
          voice: input.brandVoice ?? "Natural, warm, specific",
        },
        campaign: {
          objective: input.objective,
          offer: input.offer ?? "",
          callToAction: input.callToAction ?? "",
          angle: input.strategy.angle,
          initialHook: input.strategy.hook,
        },
        template: template
          ? {
              id: template.id,
              name: template.name,
              hookFormula: template.hookFormula,
              visualMode: input.strategy.visualMode,
            }
          : {
              narrativeType: input.strategy.narrativeType,
              visualMode: input.strategy.visualMode,
            },
        slidesToWrite: input.strategy.slides.map((slide) => ({
          index: slide.index,
          role: slide.role,
          currentKicker: slide.kicker ?? "",
          visualIntent: slide.visualIntent,
          maxHeadlineChars: slide.copyConstraints.headlineMaxCharacters,
        })),
      },
    });

    const byIndex = new Map(
      completion.data.slides.map((slide) => [slide.index, slide]),
    );

    const updatedSlides = input.strategy.slides.map((slide) => {
      const written = byIndex.get(slide.index);
      if (!written) return slide;
      const cleanSupporting = written.supportingCopy?.trim() || undefined;
      return {
        ...slide,
        kicker: written.kicker?.trim() || slide.kicker,
        message: written.message
          .trim()
          .slice(0, Math.max(40, slide.copyConstraints.headlineMaxCharacters)),
        ...(cleanSupporting
          ? { supportingCopy: cleanSupporting.slice(0, 180) }
          : {}),
      };
    });

    const newHook = (updatedSlides[0]?.message || input.strategy.hook).slice(
      0,
      120,
    );
    const cleanedHashtags = (
      completion.data.hashtags?.length
        ? completion.data.hashtags
        : input.strategy.caption.hashtags
    )
      .map((tag) => (tag.startsWith("#") ? tag : `#${tag.replace(/^#+/, "")}`))
      .slice(0, 30);

    const enrichedStrategy = tikTokSlideshowStrategySchema.parse({
      ...input.strategy,
      hook: newHook,
      slides: updatedSlides,
      caption: {
        title: (
          completion.data.captionTitle?.trim() || newHook
        ).slice(0, 90),
        description: completion.data.captionDescription.trim().slice(0, 2200),
        hashtags: cleanedHashtags,
      },
    });

    return {
      strategy: enrichedStrategy,
      enriched: true,
      provider: completion.provider,
      model: completion.model,
    };
  } catch (error) {
    console.warn("TikTok slideshow AI copywriter fell back to template copy", {
      templateId: input.strategy.templateId,
      error: error instanceof Error ? error.message : String(error),
    });
    return {
      strategy: input.strategy,
      enriched: false,
    };
  }
}
