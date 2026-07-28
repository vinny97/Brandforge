import { z } from "zod";

export const aiVideoReelInputSchema = z.object({
  clipUrl: z.string().url(),
  durationSeconds: z.number().int().min(2).max(10),
  fps: z.union([z.literal(24), z.literal(30)]).default(30),
  brandName: z.string().min(1).max(120),
  headline: z.string().min(1).max(120),
  callToAction: z.string().min(1).max(80),
  primaryColour: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  accentColour: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
});

export type AiVideoReelInput = z.infer<typeof aiVideoReelInputSchema>;

export function aiVideoReelDuration(input: AiVideoReelInput) {
  return input.durationSeconds * input.fps;
}
