import { creativeStrategySchema } from "./schema";
import { canUseAiSupportingVisual } from "./evidence-policy";
import type { AiVisualPolicy, CreativeStrategy } from "./types";

export class CreativeStrategyValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CreativeStrategyValidationError";
  }
}

export function validateCreativeStrategy(
  value: unknown,
  policy: AiVisualPolicy,
): CreativeStrategy {
  const strategy = creativeStrategySchema.parse(value);
  if (
    strategy.factualClaims.length > 0 &&
    !strategy.requiredEvidence.some((item) => item.sourceRequired)
  )
    throw new CreativeStrategyValidationError(
      "Every factual claim requires an approved evidence source.",
    );
  if (
    strategy.creativeFormat === "ai_supporting_visual" &&
    !policy.supportingVisualsEnabled
  )
    throw new CreativeStrategyValidationError(
      "AI supporting visuals are disabled for this workspace.",
    );
  if (
    strategy.creativeFormat === "ai_supporting_visual" &&
    !strategy.aiGeneration.allowed
  )
    throw new CreativeStrategyValidationError(
      "An AI supporting visual must explicitly allow AI generation.",
    );
  if (strategy.aiGeneration.allowed && policy.mode === "disabled")
    throw new CreativeStrategyValidationError(
      "The strategy attempted to use AI while AI visuals are disabled.",
    );
  if (
    strategy.creativeFormat === "ai_supporting_visual" &&
    !canUseAiSupportingVisual(strategy)
  )
    throw new CreativeStrategyValidationError(
      "An AI supporting visual cannot represent factual evidence.",
    );
  return strategy;
}
