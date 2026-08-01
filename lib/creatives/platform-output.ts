export const PLATFORM_OUTPUT_FORMATS = [
  "single_image",
  "instagram_carousel",
  "tiktok_slideshow",
  "reel",
  "text_post",
] as const;

export type PlatformOutputFormat = (typeof PLATFORM_OUTPUT_FORMATS)[number];

export const PLATFORM_OUTPUT_LABELS: Record<PlatformOutputFormat, string> = {
  single_image: "Image",
  instagram_carousel: "Instagram Carousel",
  tiktok_slideshow: "TikTok Slideshow",
  reel: "Reel",
  text_post: "Text post",
};

export function platformOutputLabel(format: PlatformOutputFormat) {
  return PLATFORM_OUTPUT_LABELS[format];
}
