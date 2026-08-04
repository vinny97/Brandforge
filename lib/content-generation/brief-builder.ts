import { randomUUID } from "node:crypto";

import type {
  ContentGenerationMode,
  MediaStrategy,
  ModeCreativeBrief,
} from "./types";
import { resolveAllowedMediaStrategies } from "./media-policy";

export type BriefBuilderInput = {
  brandId: string;
  mode: ContentGenerationMode;
  platform?: string;
  format?: string;
  objective?: string;
  prompt?: string;
  audience?: string | null;
  productOrService?: string | null;
  offer?: string | null;
  proof?: string | null;
  callToAction?: string | null;
  creativePattern?: string | null;
  preferredAssetIds?: string[];
  availableAssetIds?: string[];
  approvedAssetCount?: number;
  websiteAssetCount?: number;
  aiMediaAllowed?: boolean;
  campaignContext?: ModeCreativeBrief["campaignContext"];
  constraints?: string[];
};

function topicFromPrompt(prompt?: string, objective?: string) {
  const source = (prompt ?? objective ?? "Brand update").trim();
  return source.slice(0, 120);
}

function angleFromMode(mode: ContentGenerationMode, prompt?: string) {
  if (mode === "MANUAL" && prompt) return "prompt_led";
  if (mode === "CAMPAIGN") return "campaign_sequence";
  return "brand_led";
}

/** Build a mode-aware creative brief from existing BrandForge intelligence. */
export function buildModeCreativeBrief(
  input: BriefBuilderInput,
): ModeCreativeBrief {
  const allowedMediaStrategies = resolveAllowedMediaStrategies({
    approvedAssetCount: input.approvedAssetCount ?? 0,
    websiteAssetCount: input.websiteAssetCount ?? 0,
    aiMediaAllowed: input.aiMediaAllowed ?? false,
  });

  const constraints = [
    "Use only confirmed brand facts.",
    "Do not invent prices, reviews, statistics or customer claims.",
    "Prefer approved brand assets over generated media.",
    ...(input.constraints ?? []),
  ];

  return {
    id: randomUUID(),
    brandId: input.brandId,
    mode: input.mode,
    objective: (input.objective ?? input.prompt ?? "Build awareness").slice(
      0,
      180,
    ),
    platform: input.platform ?? "INSTAGRAM",
    format: input.format ?? "IMAGE",
    audience:
      input.audience?.trim() ||
      "People who care about this brand’s products and services",
    productOrService: input.productOrService ?? undefined,
    offer: input.offer ?? undefined,
    proof: input.proof ?? undefined,
    callToAction: input.callToAction ?? undefined,
    topic: topicFromPrompt(input.prompt, input.objective),
    angle: angleFromMode(input.mode, input.prompt),
    creativePattern: input.creativePattern ?? undefined,
    selectedPatternId: input.creativePattern ?? undefined,
    campaignStage: input.campaignContext?.stage,
    preferredAssetIds: input.preferredAssetIds ?? [],
    availableAssetIds:
      input.availableAssetIds ?? input.preferredAssetIds ?? [],
    allowedMediaStrategies,
    copyConstraints: [
      "No em dashes",
      "No invented claims, prices or testimonials",
    ],
    visualConstraints: [
      "Prefer approved brand assets",
      "No competitor media",
    ],
    factualConstraints: [
      "Only confirmed brand facts",
      "Offers must still be valid",
    ],
    campaignContext: input.campaignContext,
    constraints,
    prompt: input.prompt,
  };
}

export function mediaStrategiesForConceptMix(
  allowed: MediaStrategy[],
): [MediaStrategy, MediaStrategy, MediaStrategy] {
  const primary =
    allowed.find((item) => item === "CUSTOMER_ASSET") ??
    allowed.find((item) => item === "WEBSITE_ASSET") ??
    "TEMPLATE";
  const secondary =
    allowed.find((item) => item === "TEMPLATE") ?? "TYPOGRAPHY_ONLY";
  const creative =
    allowed.find((item) => item === "AI_GENERATED") ??
    allowed.find((item) => item === "STOCK") ??
    secondary;
  return [primary, secondary, creative];
}
