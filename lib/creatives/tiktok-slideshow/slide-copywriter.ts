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
  "Write like a real person posting natively on TikTok, NOT a corporate marketer or presentation deck.",
  "Follow the SLIDE framework:",
  "- S (Stop — slide 0): Write about the viewer or a relatable moment, NEVER open with the brand name or logo. Keep it 4–10 words, readable in under 2 seconds, with an open loop.",
  "- L (Lead in — slide 1): Make the everyday frustration or turning point felt in 1–2 short lines.",
  "- I (Introduce — slide 1 or 2): Reveal the brand or solution by slide 2 or 3 (never wait until slide 5, because most viewers drop before the end). Explain what it does in plain human words.",
  "- D (Deliver — middle slides): Deliver ONE crisp, scannable idea per slide (max 12–16 words in `message`; omit `supportingCopy` unless a brief clarifying line genuinely helps).",
  "- E (End — final slide): Close with a natural comment-driving question or low-pressure save/try prompt. Never beg for likes.",
  "Voice & formatting rules:",
  "- Use natural, conversational language (contractions, plain everyday words, mostly lowercase feel when appropriate for native/chat/notes styles).",
  "- Never use em-dashes, corporate buzzwords ('elevate', 'unlock', 'game-changer', 'seamless', 'revolutionize'), or exclamation-mark spam.",
  "- Keep kickers ultra-short (1–3 words, e.g. '01', 'THE MYTH', 'POV', 'STEP 2', 'BEFORE', 'AFTER').",
  "- Captions: lead with the main natural TikTok search phrase in the first few words, followed by one line of context, one comment question, and 1–3 specific niche hashtags (skip generic #fyp and #viral).",
  "Honesty gate (strict):",
  "- Never invent prices, discounts, percentages, user counts, revenue, ratings, customer testimonials, or fabricated first-person stories not present in the supplied brand context.",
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
