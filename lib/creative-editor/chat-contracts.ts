import { z } from "zod";

export const creativeEditPlanIntents = [
  "STRUCTURED_EDIT",
  "LOCALIZED_IMAGE_EDIT",
  "BROAD_IMAGE_EDIT",
  "REGENERATE_CREATIVE",
  "CHANGE_FORMAT",
  "CAPTION_ONLY",
  "CLARIFICATION_REQUIRED",
  "UNSUPPORTED",
] as const;

const layerId = z.string().min(8).max(180);
const finite = z.number().finite();
const point = z.object({ x: finite, y: finite }).strict();
const bounds = point
  .extend({
    width: finite.positive(),
    height: finite.positive(),
  })
  .strict();
const crop = z
  .object({
    x: finite.min(0).max(1),
    y: finite.min(0).max(1),
    width: finite.positive().max(1),
    height: finite.positive().max(1),
  })
  .strict()
  .refine(
    (value) => value.x + value.width <= 1 && value.y + value.height <= 1,
    "Crop must stay within the source image.",
  );

export const creativeChatOperationSchema = z.discriminatedUnion("type", [
  z
    .object({
      type: z.literal("UPDATE_TEXT"),
      layerId,
      value: z.string().trim().max(2_200),
    })
    .strict(),
  z
    .object({
      type: z.literal("REWRITE_TEXT"),
      layerId,
      value: z.string().trim().min(1).max(2_200),
    })
    .strict(),
  z
    .object({ type: z.literal("MOVE_LAYER"), layerId, position: point })
    .strict(),
  z
    .object({
      type: z.literal("ALIGN_LAYER"),
      layerId,
      alignment: z.enum(["LEFT", "CENTRE", "RIGHT", "TOP", "MIDDLE", "BOTTOM"]),
    })
    .strict(),
  z
    .object({
      type: z.literal("RESIZE_LAYER"),
      layerId,
      scale: finite.min(0.5).max(2),
    })
    .strict(),
  z
    .object({
      type: z.literal("SET_LAYER_BOUNDS"),
      layerId,
      bounds,
    })
    .strict(),
  z
    .object({
      type: z.literal("CHANGE_FONT_TOKEN"),
      layerId,
      fontToken: z.string().min(2).max(64),
    })
    .strict(),
  z
    .object({
      type: z.literal("CHANGE_COLOUR_TOKEN"),
      layerId,
      target: z.enum(["TEXT", "BACKGROUND", "FILL", "STROKE"]),
      colourToken: z.string().min(2).max(64),
    })
    .strict(),
  z
    .object({
      type: z.literal("REPLACE_IMAGE"),
      layerId,
      assetId: z.string().uuid(),
    })
    .strict(),
  z.object({ type: z.literal("SET_CROP"), layerId, crop }).strict(),
  z
    .object({
      type: z.literal("CHANGE_Z_INDEX"),
      layerId,
      zIndex: z.number().int().min(0).max(1_000),
    })
    .strict(),
  z.object({ type: z.literal("SHOW_LAYER"), layerId }).strict(),
  z.object({ type: z.literal("HIDE_LAYER"), layerId }).strict(),
  z
    .object({
      type: z.literal("RESET_LAYER"),
      layerId,
      source: z.enum(["GENERATED_DOCUMENT", "SAVED_VERSION"]),
    })
    .strict(),
  z
    .object({
      type: z.literal("RESET_DOCUMENT"),
      source: z.enum(["GENERATED_DOCUMENT", "SAVED_VERSION"]),
    })
    .strict(),
  z
    .object({
      type: z.literal("UPDATE_CAPTION"),
      value: z.string().trim().max(2_200),
    })
    .strict(),
]);

export const creativeEditPlanSchema = z
  .object({
    intent: z.enum(creativeEditPlanIntents),
    operations: z.array(creativeChatOperationSchema).max(12),
    requiresConfirmation: z.boolean(),
    estimatedCredits: z.number().int().min(0).max(100),
    clarificationQuestion: z.string().trim().min(1).max(240).optional(),
    responseMessage: z.string().trim().min(1).max(500),
    warnings: z.array(z.string().trim().min(1).max(240)).max(8),
  })
  .strict()
  .superRefine((plan, context) => {
    if (plan.intent === "CLARIFICATION_REQUIRED" && !plan.clarificationQuestion)
      context.addIssue({
        code: "custom",
        path: ["clarificationQuestion"],
        message: "Clarification plans require one concise question.",
      });
    if (plan.intent === "STRUCTURED_EDIT" && !plan.operations.length)
      context.addIssue({
        code: "custom",
        path: ["operations"],
        message: "Structured edits require at least one operation.",
      });
    if (
      plan.intent !== "STRUCTURED_EDIT" &&
      plan.intent !== "CAPTION_ONLY" &&
      plan.operations.length
    )
      context.addIssue({
        code: "custom",
        path: ["operations"],
        message: "Non-structured intents cannot include editor operations.",
      });
  });

export type CreativeChatOperation = z.infer<typeof creativeChatOperationSchema>;
export type CreativeEditPlan = z.infer<typeof creativeEditPlanSchema>;

export type CreativeEditorConversationTurn = {
  role: "USER" | "ASSISTANT";
  content: string;
};

export type CreativeEditorChatContext = {
  selectedLayerId: string | null;
  layers: Array<{
    id: string;
    name: string;
    semanticRole: string;
    type: string;
    visible: boolean;
    locked: boolean;
    geometry: { x: number; y: number; width: number; height: number };
    text?: string;
    assetId?: string;
    allowedOperations: string[];
    allowedFontTokens: string[];
    allowedColourTokens: string[];
  }>;
  format: { width: number; height: number };
  safeArea: { x: number; y: number; width: number; height: number };
  colourTokens: Array<{ token: string; value: string }>;
  fontTokens: string[];
  approvedAssets: Array<{ id: string; label: string; source: string }>;
  conversation: CreativeEditorConversationTurn[];
};

export const editorChatRequestSchema = z
  .object({
    projectId: z.string().uuid(),
    documentId: z.string().uuid(),
    expectedRevision: z.number().int().nonnegative(),
    instruction: z.string().trim().min(1).max(1_000),
    selectedLayerId: z.string().min(8).max(180).nullable().default(null),
    conversation: z
      .array(
        z
          .object({
            role: z.enum(["USER", "ASSISTANT"]),
            content: z.string().trim().min(1).max(500),
          })
          .strict(),
      )
      .max(8)
      .default([]),
    confirmed: z.boolean().default(false),
  })
  .strict();
