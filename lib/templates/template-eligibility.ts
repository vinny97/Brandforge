import type {
  BusinessCharacteristic,
  BusinessModel,
} from "@/lib/content-intelligence/types";
import type { EvidenceType } from "@/lib/creatives/strategy/types";

export type TemplateRiskLevel = "LOW" | "MEDIUM" | "HIGH";

export type TemplateEligibilityRules = {
  businessModels?: readonly BusinessModel[];
  excludedBusinessModels?: readonly BusinessModel[];
  requiredCharacteristics?: readonly BusinessCharacteristic[];
  supportedPillars?: readonly string[];
  requiredEvidenceTypes?: readonly EvidenceType[];
  requiresAssetPermission?: boolean;
  autopilotEligible?: boolean;
  requiresManualApprovalWhenAutopilot?: boolean;
};

export type TemplateEligibilityInput = {
  businessModel?: BusinessModel;
  characteristics?: BusinessCharacteristic[];
  contentPillar?: string;
  evidenceTypes?: EvidenceType[];
  assetPermissionConfirmed?: boolean;
  autopilot?: boolean;
};

export type TemplateEligibilityResult = {
  eligible: boolean;
  reasonCodes: Array<
    | "BUSINESS_MODEL_UNSUPPORTED"
    | "BUSINESS_MODEL_EXCLUDED"
    | "CHARACTERISTIC_REQUIRED"
    | "CONTENT_PILLAR_UNSUPPORTED"
    | "EVIDENCE_REQUIRED"
    | "ASSET_PERMISSION_REQUIRED"
    | "AUTOPILOT_DISABLED"
    | "MANUAL_APPROVAL_REQUIRED"
  >;
};

/** Pure, conservative gate used before a qualified renderer can be selected. */
export function evaluateTemplateEligibility(
  rules: TemplateEligibilityRules | undefined,
  input: TemplateEligibilityInput,
): TemplateEligibilityResult {
  if (!rules) return { eligible: true, reasonCodes: [] };
  const reasonCodes: TemplateEligibilityResult["reasonCodes"] = [];
  if (rules.businessModels?.length) {
    if (
      !input.businessModel ||
      !rules.businessModels.includes(input.businessModel)
    )
      reasonCodes.push("BUSINESS_MODEL_UNSUPPORTED");
  }
  if (
    input.businessModel &&
    rules.excludedBusinessModels?.includes(input.businessModel)
  )
    reasonCodes.push("BUSINESS_MODEL_EXCLUDED");
  if (
    rules.requiredCharacteristics?.some(
      (value) => !input.characteristics?.includes(value),
    )
  )
    reasonCodes.push("CHARACTERISTIC_REQUIRED");
  if (
    rules.supportedPillars?.length &&
    (!input.contentPillar ||
      !rules.supportedPillars.includes(input.contentPillar))
  )
    reasonCodes.push("CONTENT_PILLAR_UNSUPPORTED");
  if (
    rules.requiredEvidenceTypes?.some(
      (value) => !input.evidenceTypes?.includes(value),
    )
  )
    reasonCodes.push("EVIDENCE_REQUIRED");
  if (rules.requiresAssetPermission && !input.assetPermissionConfirmed)
    reasonCodes.push("ASSET_PERMISSION_REQUIRED");
  if (input.autopilot && !rules.autopilotEligible)
    reasonCodes.push("AUTOPILOT_DISABLED");
  if (input.autopilot && rules.requiresManualApprovalWhenAutopilot)
    reasonCodes.push("MANUAL_APPROVAL_REQUIRED");
  return { eligible: reasonCodes.length === 0, reasonCodes };
}
