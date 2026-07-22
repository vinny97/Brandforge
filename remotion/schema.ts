import { z } from "zod";

export const brandMotionPropsSchema = z.object({
  brandName: z.string().min(2).max(120),
  headline: z.string().min(2).max(90),
  supportingCopy: z.string().max(180).nullable(),
  callToAction: z.string().min(2).max(40),
  primaryColour: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  accentColour: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  backgroundColour: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  foregroundColour: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  imageUrl: z.string().url().optional(),
  logoUrl: z.string().url().optional(),
});

export type BrandMotionProps = z.infer<typeof brandMotionPropsSchema>;

export const demoBrandMotionProps: BrandMotionProps = {
  brandName: "Canal Street Coffee",
  headline: "Your 3pm reset, poured.",
  supportingCopy: "Good coffee. No long meeting required.",
  callToAction: "Drop in today",
  primaryColour: "#6F4E37",
  accentColour: "#C45A2D",
  backgroundColour: "#FFFDF9",
  foregroundColour: "#211A17",
};
