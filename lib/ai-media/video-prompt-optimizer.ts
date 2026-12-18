import type { VideoAspectRatio, VideoMode } from "./types";

/**
 * Generates a structured animation prompt (for Image-to-Video) or an optimized
 * scene prompt (for Text-to-Video) tailored for BrandForge commercial video output.
 */
export function buildOptimizedVideoPrompt(input: {
  mode: VideoMode;
  userPrompt: string;
  aspectRatio: VideoAspectRatio;
  durationSeconds: number;
  brandName?: string;
}): string {
  const cleaned = input.userPrompt.trim().replace(/\s+/g, " ");
  const framing =
    input.aspectRatio === "9:16"
      ? "vertical social framing"
      : input.aspectRatio === "1:1"
        ? "balanced square framing"
        : "widescreen cinematic framing";

  if (input.mode === "image_to_video") {
    const motionDirective = cleaned.length
      ? cleaned
      : "Subtle natural camera push-in with gentle ambient lighting movement";
    return [
      `Animate the reference image smoothly over ${input.durationSeconds} seconds (${framing}).`,
      `Motion direction: ${motionDirective}.`,
      "Preserve subject identity, product details, and any visible brand elements without warping or flickering.",
      "Deliver clean commercial lighting, stable focus, and fluid motion.",
    ].join(" ");
  }

  const brandContext = input.brandName
    ? `Commercial brand visual for ${input.brandName}.`
    : "High-craft commercial brand video.";
  return [
    `${brandContext} Scene (${input.durationSeconds}s, ${framing}): ${cleaned}.`,
    "Use smooth stabilized camera movement, crisp lighting, natural motion physics, and clean visual composition.",
  ].join(" ");
}
