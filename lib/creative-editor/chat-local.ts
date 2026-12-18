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
  if (explicit.length > 1) {
    const editable = explicit.filter((layer) => layer.visible && !layer.locked);
    if (editable.length === 1) return { layer: editable[0]! };
    if (/\blogo\b/.test(instruction)) {
      const imageLogo = editable.filter((layer) => layer.type === "IMAGE");
      if (imageLogo.length === 1) return { layer: imageLogo[0]! };
    }
    return {
      question: `There are ${explicit.length} matching layers. Which one should I change?`,
    };
  }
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

function cornerPosition(
  document: EditableCreativeDocumentV1,
  layer: EditableCreativeLayerV1,
  instruction: string,
): { x: number; y: number; label: string } | null {
  const isTop = /\btop\b/.test(instruction);
  const isBottom = /\bbottom\b/.test(instruction);
  const isLeft = /\bleft\b/.test(instruction);
  const isRight = /\bright\b/.test(instruction);
  if ((!isTop && !isBottom) || (!isLeft && !isRight)) return null;
  const bounds = layer.constraints.safeBounds ?? document.policy.safeArea;
  const x = isLeft
    ? bounds.x
    : Math.max(bounds.x, bounds.x + bounds.width - layer.geometry.width);
  const y = isTop
    ? bounds.y
    : Math.max(bounds.y, bounds.y + bounds.height - layer.geometry.height);
  const label = `${isTop ? "top" : "bottom"} ${isLeft ? "left" : "right"}`;
  return { x, y, label };
}

function extractDirectTextReplacement(rawInstruction: string): string | null {
  const match = rawInstruction
    .trim()
    .match(
      /\b(?:to|say)\s+(?:"([^"]{1,300})"|'([^']{1,300})'|“([^”]{1,300})”)\s*[.!]?$/i,
    );
  const value = (match?.[1] ?? match?.[2] ?? match?.[3] ?? "").trim();
  return value.length > 0 ? value : null;
}

function resolveColourToken(
  layer: EditableCreativeLayerV1,
  instruction: string,
): { token: string; label: string } | null {
  const candidates: Array<{ pattern: RegExp; token: string; label: string }> = [
    { pattern: /\bwhite\b/, token: "fixed.white", label: "white" },
    { pattern: /\bprimary\b/, token: "brand.primary", label: "brand primary" },
    { pattern: /\baccent\b/, token: "brand.accent", label: "brand accent" },
    {
      pattern: /\b(dark|background)\b/,
      token: "brand.background",
      label: "brand dark",
    },
    {
      pattern: /\b(light|foreground)\b/,
      token: "brand.foreground",
      label: "brand light",
    },
  ];
  const matched = candidates.find((candidate) =>
    candidate.pattern.test(instruction),
  );
  if (!matched) return null;
  if (
    layer.constraints.allowedColourTokens?.length &&
    !layer.constraints.allowedColourTokens.includes(matched.token)
  ) {
    return null;
  }
  return { token: matched.token, label: matched.label };
}

export function resolveLocalCreativeEditorCommand(input: {
  instruction: string;
  document: EditableCreativeDocumentV1;
  selectedLayerId: string | null;
}): LocalChatResolution {
  const rawInstruction = input.instruction.trim();
  const instruction = rawInstruction.toLowerCase();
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

  if (layer.type === "TEXT") {
    const directText = extractDirectTextReplacement(rawInstruction);
    if (
      directText &&
      /\b(change|set|update|make|replace|write)\b/.test(instruction)
    ) {
      return plan(
        [{ type: "UPDATE_TEXT", layerId: layer.id, value: directText }],
        `Updated ${layer.name.toLowerCase()} text.`,
      );
    }
  }

  if (
    /\b(colour|color|white|primary|accent)\b/.test(instruction) &&
    /\b(make|change|set|turn)\b/.test(instruction) &&
    (layer.type === "TEXT" || layer.type === "SHAPE")
  ) {
    const colour = resolveColourToken(layer, instruction);
    if (colour) {
      return plan(
        [
          {
            type: "CHANGE_COLOUR_TOKEN",
            layerId: layer.id,
            target: layer.type === "TEXT" ? "TEXT" : "FILL",
            colourToken: colour.token,
          },
        ],
        `Changed ${layer.name.toLowerCase()} to ${colour.label}.`,
      );
    }
  }

  const corner = cornerPosition(input.document, layer, instruction);
  if (corner)
    return plan(
      [
        {
          type: "MOVE_LAYER",
          layerId: layer.id,
          position: { x: corner.x, y: corner.y },
        },
      ],
      `Moved ${layer.name.toLowerCase()} to the ${corner.label} corner.`,
    );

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
