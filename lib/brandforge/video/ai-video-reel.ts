import { z } from "zod";

export const aiVideoReelOverlayStyles = [
  "editorial",
  "classic_outline",
  "white_box",
  "subtitle_pill",
] as const;

export type AiVideoReelOverlayStyle = (typeof aiVideoReelOverlayStyles)[number];

export const aiVideoReelInputSchema = z.object({
  clipUrl: z.string().url(),
  durationSeconds: z.number().int().min(2).max(30),
  fps: z.union([z.literal(24), z.literal(30)]).default(30),
  brandName: z.string().min(1).max(120),
  headline: z.string().min(1).max(280),
  callToAction: z.string().min(1).max(80),
  primaryColour: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  accentColour: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  overlayStyle: z.enum(aiVideoReelOverlayStyles).optional(),
});

export type AiVideoReelInput = z.infer<typeof aiVideoReelInputSchema>;

export function aiVideoReelDuration(input: AiVideoReelInput) {
  return input.durationSeconds * input.fps;
}
