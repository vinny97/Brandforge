import type { CreativeFormat } from "@/lib/creatives/strategy/types";

export const TIKTOK_SLIDESHOW_NARRATIVE_TYPES = [
  "problem_solution",
  "educational_list",
  "founder_story",
  "product_walkthrough",
  "before_after",
  "contrarian_opinion",
  "case_study",
  "timely_opportunity",
  "relatable_story",
] as const;
export type TikTokSlideshowNarrativeType =
  (typeof TIKTOK_SLIDESHOW_NARRATIVE_TYPES)[number];

export const INITIAL_TIKTOK_SLIDESHOW_NARRATIVES = [
  "problem_solution",
  "educational_list",
  "founder_story",
  "product_walkthrough",
  "before_after",
] as const satisfies readonly TikTokSlideshowNarrativeType[];

export const TIKTOK_SLIDESHOW_VISUAL_MODES = [
  "whatsapp_chat",
  "ai_chat_answer",
  "plain_text_highlight",
  "email_screenshot",
  "three_signs_list",
  "native_tiktok",
  "tiktok_white_box",
  "iphone_notes",
  "split_before_after",
  "polaroid_scrapbook",
  "magazine_cover",
  "bold_stat_card",
  "bold_contrast",
  "product_showcase",
  "branded_editorial",
] as const;
export type TikTokSlideshowVisualMode =
  (typeof TIKTOK_SLIDESHOW_VISUAL_MODES)[number];

export const TIKTOK_SLIDE_ROLES = [
  "hook",
  "problem",
  "agitation",
  "insight",
  "solution",
  "demonstration",
  "proof",
  "cta",
] as const;
export type TikTokSlideRole = (typeof TIKTOK_SLIDE_ROLES)[number];

export const TIKTOK_SLIDE_SOURCE_TYPES = [
  "brand_asset",
  "product_screenshot",
  "website_capture",
  "structured_visual",
  "riverflow_supporting_visual",
  "typography",
] as const;
export type TikTokSlideSourceType = (typeof TIKTOK_SLIDE_SOURCE_TYPES)[number];

export type TikTokSlideshowSlideStrategy = {
  index: number;
  role: TikTokSlideRole;
  kicker?: string;
  message: string;
  supportingCopy?: string;
  visualIntent: string;
  preferredSourceTypes: TikTokSlideSourceType[];
  creativeFormat: CreativeFormat;
  requiredEvidence: Array<{
    type: string;
    description: string;
    sourceRequired: boolean;
  }>;
  textPosition: "top" | "middle" | "bottom";
  copyConstraints: {
    headlineMaxCharacters: number;
    bodyMaxCharacters?: number;
    maxLines: number;
  };
};

export type TikTokSlideshowStrategy = {
  version: 1;
  templateId?: string;
  narrativeType: TikTokSlideshowNarrativeType;
  visualMode: TikTokSlideshowVisualMode;
  hook: string;
  angle: string;
  storytellingReason: string;
  slideCount: number;
  coverSlideIndex: number;
  slides: TikTokSlideshowSlideStrategy[];
  caption: {
    title?: string;
    description: string;
    hashtags: string[];
  };
  musicMode: "auto" | "none";
  requiresApproval: boolean;
  approvalReasons: string[];
};
