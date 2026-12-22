import { z } from "zod";
import { CREATIVE_FORMATS } from "@/lib/creatives/strategy/types";
import {
  TIKTOK_SLIDESHOW_NARRATIVE_TYPES,
  TIKTOK_SLIDESHOW_VISUAL_MODES,
  TIKTOK_SLIDE_ROLES,
  TIKTOK_SLIDE_SOURCE_TYPES,
} from "./types";

export const tikTokSlideshowSlideStrategySchema = z.strictObject({
  index: z.number().int().min(0).max(7),
  role: z.enum(TIKTOK_SLIDE_ROLES),
  kicker: z.string().trim().min(1).max(40).optional(),
  message: z.string().trim().min(1).max(280),
  supportingCopy: z.string().trim().min(1).max(280).optional(),
  visualIntent: z.string().trim().min(1).max(500),
  preferredSourceTypes: z
    .array(z.enum(TIKTOK_SLIDE_SOURCE_TYPES))
    .min(1)
    .max(6),
  creativeFormat: z.enum(CREATIVE_FORMATS),
  requiredEvidence: z
    .array(
      z.strictObject({
        type: z.string().trim().min(1).max(80),
        description: z.string().trim().min(1).max(280),
        sourceRequired: z.boolean(),
      }),
    )
    .max(8),
  textPosition: z.enum(["top", "middle", "bottom"]),
  copyConstraints: z.strictObject({
    headlineMaxCharacters: z.number().int().min(20).max(120),
    bodyMaxCharacters: z.number().int().min(20).max(280).optional(),
    maxLines: z.number().int().min(1).max(8),
  }),
});

export const tikTokSlideshowStrategySchema = z
  .strictObject({
    version: z.literal(1),
    templateId: z.string().trim().min(1).max(80).optional(),
    narrativeType: z.enum(TIKTOK_SLIDESHOW_NARRATIVE_TYPES),
    visualMode: z.enum(TIKTOK_SLIDESHOW_VISUAL_MODES),
    hook: z.string().trim().min(1).max(120),
    angle: z.string().trim().min(1).max(280),
    storytellingReason: z.string().trim().min(1).max(500),
    slideCount: z.number().int().min(4).max(8),
    coverSlideIndex: z.number().int().min(0).max(7),
    slides: z.array(tikTokSlideshowSlideStrategySchema).min(4).max(8),
    caption: z.strictObject({
      title: z.string().trim().min(1).max(90).optional(),
      description: z.string().trim().min(1).max(2200),
      hashtags: z.array(z.string().trim().min(1).max(100)).max(30),
    }),
    musicMode: z.enum(["auto", "none"]),
    requiresApproval: z.boolean(),
    approvalReasons: z.array(z.string().trim().min(1).max(280)).max(12),
  })
  .superRefine((strategy, context) => {
    if (strategy.slideCount !== strategy.slides.length)
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["slideCount"],
        message: "Slide count must match the number of slides.",
      });
    if (strategy.coverSlideIndex >= strategy.slides.length)
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["coverSlideIndex"],
        message: "Cover slide must exist in the slideshow.",
      });
    strategy.slides.forEach((slide, index) => {
      if (slide.index !== index)
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["slides", index, "index"],
          message: "Slide indices must be contiguous and zero based.",
        });
    });
    if (strategy.slides[0]?.role !== "hook")
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["slides", 0, "role"],
        message: "The first slide must be the hook.",
      });
    if (strategy.slides.at(-1)?.role !== "cta")
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["slides", strategy.slides.length - 1, "role"],
        message: "The final slide must be the call to action.",
      });
  });
