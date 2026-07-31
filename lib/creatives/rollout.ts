export type CreativeRolloutSettings = {
  creativeStrategyEnabled: boolean;
  creativeVarietyEnabled: boolean;
  aiVisualMode:
    | "disabled"
    | "supporting_visuals_only"
    | "allowed_with_review"
    | "autopilot_allowed";
  legacyCreativePipelineEnabled: boolean;
};
export function resolveCreativePipeline(settings: CreativeRolloutSettings) {
  if (!settings.creativeStrategyEnabled) return "legacy" as const;
  return "strategy" as const;
}
export function canAutopilotAiVisual(settings: CreativeRolloutSettings) {
  return (
    settings.creativeStrategyEnabled &&
    settings.aiVisualMode === "autopilot_allowed"
  );
}
