export type ProductionBetaDecision = {
  enabled: boolean;
  primaryProvider?: "riverflow";
  fallbackProvider?: "openai";
  approvalRequired: boolean;
  reason: string;
};
export function resolveProductionBeta(input: {
  workspaceId: string;
  allowedWorkspaceIds: string[];
  riverflowConfigured: boolean;
  openAiConfigured: boolean;
  aiVisualAutopilotAllowed: boolean;
}): ProductionBetaDecision {
  if (!input.allowedWorkspaceIds.includes(input.workspaceId))
    return {
      enabled: false,
      approvalRequired: true,
      reason: "WORKSPACE_NOT_ALLOWLISTED",
    };
  if (!input.riverflowConfigured)
    return {
      enabled: false,
      approvalRequired: true,
      reason: "RIVERFLOW_NOT_CONFIGURED",
    };
  if (!input.openAiConfigured)
    return {
      enabled: false,
      approvalRequired: true,
      reason: "OPENAI_FALLBACK_NOT_CONFIGURED",
    };
  return {
    enabled: true,
    primaryProvider: "riverflow",
    fallbackProvider: "openai",
    approvalRequired: !input.aiVisualAutopilotAllowed,
    reason: "BETA_ENABLED",
  };
}
