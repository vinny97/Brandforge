import { z } from "zod";

export const reelInputSchema = z.object({
  composition: z.enum([
    "animated_offer",
    "product_spotlight",
    "service_spotlight",
    "three_quick_tips",
    "testimonial",
    "carousel_to_reel",
  ]),
  motionStyle: z.enum(["minimal", "bold", "premium", "playful"]),
  brand: z.object({
    name: z.string(),
    logoUrl: z.string().url().nullable(),
    colours: z.object({
      background: z.string(),
      foreground: z.string(),
      accent: z.string(),
      secondary: z.string(),
    }),
    fonts: z.object({ heading: z.string(), body: z.string() }),
  }),
  scenes: z
    .array(
      z.object({
        durationFrames: z.number().int().min(1),
        headline: z.string(),
        body: z.string(),
        imageUrl: z.string().url().nullable(),
        motionPreset: z.string(),
        transitionPreset: z.string(),
      }),
    )
    .min(1),
  callToAction: z.string(),
  fps: z.union([z.literal(24), z.literal(30)]),
  audioUrl: z.string().url().nullable().optional(),
  audioVolume: z.number().min(0).max(1).default(0.2),
});
export type ReelInput = z.infer<typeof reelInputSchema>;

const compositionIds: Record<ReelInput["composition"], string> = {
  animated_offer: "Animated-Offer",
  product_spotlight: "Product-Spotlight",
  service_spotlight: "Service-Spotlight",
  three_quick_tips: "Three-Quick-Tips",
  testimonial: "Testimonial",
  carousel_to_reel: "Carousel-to-Reel",
};

export function remotionCompositionId(composition: ReelInput["composition"]) {
  return compositionIds[composition];
}

export function reelDuration(input: ReelInput) {
  return input.scenes.reduce((total, scene) => total + scene.durationFrames, 0);
}
