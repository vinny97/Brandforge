import { z } from "zod";
import { structuredVisualSchema } from "./schema";

export type StructuredVisual = z.infer<typeof structuredVisualSchema>;
export type StructuredVisualBrand = {
  primaryColour: string;
  accentColour: string;
  backgroundColour: string;
  foregroundColour: string;
};
