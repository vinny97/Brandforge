import type { CreativeChatOperation, CreativeEditPlan } from "./chat-contracts";
import type {
  EditableCreativeDocumentV1,
  EditableCreativeLayerV1,
} from "./contracts";

export type LocalChatResolution =
  | { kind: "PLAN"; plan: CreativeEditPlan }
  | { kind: "HISTORY"; action: "UNDO" | "REDO"; message: string }
  | { kind: "AI_REQUIRED" };

function plan(
  operations: CreativeChatOperation[],
  responseMessage: string,
): LocalChatResolution {
  return {
    kind: "PLAN",
    plan: {
      intent: "STRUCTURED_EDIT",
      operations,
      requiresConfirmation: false,
      estimatedCredits: 0,
      responseMessage,
      warnings: [],
    },
  };
}

function clarification(question: string): LocalChatResolution {
  return {
    kind: "PLAN",
    plan: {
      intent: "CLARIFICATION_REQUIRED",
      operations: [],
      requiresConfirmation: false,
      estimatedCredits: 0,
      clarificationQuestion: question,
      responseMessage: question,
      warnings: [],
    },
  };
}

function matchesTarget(layer: EditableCreativeLayerV1, instruction: string) {
  const text = `${layer.name} ${layer.semanticRole}`.toLowerCase();
  if (/\blogo\b/.test(instruction)) return text.includes("logo");
  if (/\bheadline\b|\btitle\b/.test(instruction))
    return text.includes("headline");
  if (/\bsupporting\b|\bbody\b|\bdescription\b/.test(instruction))
    return text.includes("body") || text.includes("supporting");
  if (/\bcta\b|\bbutton\b|\bcall to action\b/.test(instruction))
    return text.includes("cta") || text.includes("call");
  if (/\bproduct\b|\bphoto\b|\bimage\b/.test(instruction))
    return (
      layer.type === "IMAGE" &&
      (text.includes("product") || !text.includes("logo"))
    );
  return false;
}

function targetLayer(
  document: EditableCreativeDocumentV1,
  instruction: string,
  selectedLayerId: string | null,
) {
  const explicit = document.layers.filter((layer) =>
    matchesTarget(layer, instruction),
  );
  if (explicit.length === 1) return { layer: explicit[0]! };
  if (explicit.length > 1)
    return {
      question: `There are ${explicit.length} matching layers. Which one should I change?`,
    };
  if (
    selectedLayerId &&
    (/\bthis\b|\bselected\b/.test(instruction) ||
      !/\b(logo|headline|title|supporting|body|description|cta|button|product|photo|image)\b/.test(
        instruction,
      ))
  )
    return {
      layer:
        document.layers.find((layer) => layer.id === selectedLayerId) ?? null,
    };
  return { layer: null };
}

function resized(layer: EditableCreativeLayerV1, scale: number) {
  return {
    type: "RESIZE_LAYER" as const,
    layerId: layer.id,
    scale,
  };
}

export function resolveLocalCreativeEditorCommand(input: {
  instruction: string;
  document: EditableCreativeDocumentV1;
  selectedLayerId: string | null;
}): LocalChatResolution {
  const instruction = input.instruction.trim().toLowerCase();
  if (/^(undo|undo that|undo last change)[.!]?$/.test(instruction))
    return {
      kind: "HISTORY",
      action: "UNDO",
      message: "Undid the last change.",
    };
  if (/^(redo|redo that|redo last change)[.!]?$/.test(instruction))
    return {
      kind: "HISTORY",
      action: "REDO",
      message: "Redid the last change.",
    };
  if (/^(reset|restore) (the )?(whole )?design/.test(instruction))
    return plan(
      [{ type: "RESET_DOCUMENT", source: "SAVED_VERSION" }],
      "Reset the design to the saved version.",
    );
  if (/make (it|this|the design) better/.test(instruction))
    return clarification(
      "What would you like to improve: the wording, layout, colour, or image?",
    );

  const target = targetLayer(
    input.document,
    instruction,
    input.selectedLayerId,
  );
  if (target.question) return clarification(target.question);
  const layer = target.layer;
  const needsTarget =
    /\b(centre|center|hide|show|move|higher|lower|left|right|bigger|larger|smaller|reset)\b/.test(
      instruction,
    );
  if (needsTarget && !layer)
    return clarification("Which layer would you like me to change?");
  if (!layer) return { kind: "AI_REQUIRED" };

  if (/\b(centre|center)\b/.test(instruction))
    return plan(
      [{ type: "ALIGN_LAYER", layerId: layer.id, alignment: "CENTRE" }],
      `Centred ${layer.name.toLowerCase()}.`,
    );
  if (/\bhide\b/.test(instruction))
    return plan(
      [{ type: "HIDE_LAYER", layerId: layer.id }],
      `Hid ${layer.name.toLowerCase()}.`,
    );
  if (/\bshow\b/.test(instruction))
    return plan(
      [{ type: "SHOW_LAYER", layerId: layer.id }],
      `Showed ${layer.name.toLowerCase()}.`,
    );
  if (/\breset\b/.test(instruction))
    return plan(
      [
        {
          type: "RESET_LAYER",
          layerId: layer.id,
          source: "SAVED_VERSION",
        },
      ],
      `Reset ${layer.name.toLowerCase()}.`,
    );
  if (/\b(bigger|larger)\b/.test(instruction))
    return plan(
      [resized(layer, 1.1)],
      `Made ${layer.name.toLowerCase()} bigger.`,
    );
  if (/\bsmaller\b/.test(instruction))
    return plan(
      [resized(layer, 0.9)],
      `Made ${layer.name.toLowerCase()} smaller.`,
    );
  const stepX = input.document.format.width * 0.04;
  const stepY = input.document.format.height * 0.04;
  if (/\b(higher|up)\b/.test(instruction))
    return plan(
      [
        {
          type: "MOVE_LAYER",
          layerId: layer.id,
          position: {
            x: layer.geometry.x,
            y: layer.geometry.y - stepY,
          },
        },
      ],
      `Moved ${layer.name.toLowerCase()} higher.`,
    );
  if (/\b(lower|down)\b/.test(instruction))
    return plan(
      [
        {
          type: "MOVE_LAYER",
          layerId: layer.id,
          position: {
            x: layer.geometry.x,
            y: layer.geometry.y + stepY,
          },
        },
      ],
      `Moved ${layer.name.toLowerCase()} lower.`,
    );
  if (/\bleft\b/.test(instruction))
    return plan(
      [
        {
          type: "MOVE_LAYER",
          layerId: layer.id,
          position: {
            x: layer.geometry.x - stepX,
            y: layer.geometry.y,
          },
        },
      ],
      `Moved ${layer.name.toLowerCase()} left.`,
    );
  if (/\bright\b/.test(instruction))
    return plan(
      [
        {
          type: "MOVE_LAYER",
          layerId: layer.id,
          position: {
            x: layer.geometry.x + stepX,
            y: layer.geometry.y,
          },
        },
      ],
      `Moved ${layer.name.toLowerCase()} right.`,
    );
  return { kind: "AI_REQUIRED" };
}
