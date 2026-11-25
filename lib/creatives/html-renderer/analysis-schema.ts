import { z } from "zod";

const unit = z.number().min(0).max(1);
const position = z.enum([
  "top-left",
  "top-right",
  "center",
  "bottom-left",
  "bottom-right",
]);
const protectedRegion = z.object({
  x: unit,
  y: unit,
  width: unit,
  height: unit,
  kind: z.enum(["face", "person", "product", "logo", "interface", "subject"]),
  confidence: unit.optional(),
  source: z.enum(["explicit", "local-saliency"]).optional(),
});

export const creativeImageAnalysisSchema = z
  .object({
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    aspectRatio: z.number().positive(),
    averageLuminance: unit,
    focalPoint: z.object({ x: unit, y: unit }),
    suggestedObjectPosition: z.string().min(3).max(32),
    suggestedTextPosition: position,
    suggestedTextColor: z.enum(["light", "dark"]),
    suggestedContrastTreatment: z.enum([
      "none",
      "dark-gradient",
      "light-gradient",
      "dark-scrim",
      "glass",
    ]),
    regions: z.array(
      z.object({
        position: position.exclude(["center"]),
        luminance: unit,
        detail: unit,
        quietScore: unit,
      }),
    ),
    estimatedProtectedRegions: z.array(protectedRegion),
  })
  .refine(
    (analysis) =>
      analysis.estimatedProtectedRegions.every(
        (region) =>
          region.x + region.width <= 1 && region.y + region.height <= 1,
      ),
    { message: "Protected regions must remain inside the image." },
  );
