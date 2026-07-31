import { z } from "zod";

const boundedText = (maximum: number) => z.string().trim().min(1).max(maximum);
const columnSchema = z.object({
  label: boundedText(48),
  points: z.array(boundedText(110)).min(1).max(5),
});

export const comparisonVisualSchema = z
  .object({
    type: z.literal("comparison"),
    headline: boundedText(96),
    left: columnSchema,
    right: columnSchema,
    footer: boundedText(100).optional(),
    cta: boundedText(42).optional(),
  })
  .strict();

export const checklistVisualSchema = z
  .object({
    type: z.literal("checklist"),
    headline: boundedText(96),
    items: z.array(boundedText(110)).min(2).max(6),
    footer: boundedText(100).optional(),
    cta: boundedText(42).optional(),
  })
  .strict();

export const processVisualSchema = z
  .object({
    type: z.literal("process"),
    headline: boundedText(96),
    steps: z
      .array(
        z.object({ title: boundedText(48), body: boundedText(100) }).strict(),
      )
      .min(2)
      .max(5),
    cta: boundedText(42).optional(),
  })
  .strict();

export const structuredVisualSchema = z.discriminatedUnion("type", [
  comparisonVisualSchema,
  checklistVisualSchema,
  processVisualSchema,
]);
