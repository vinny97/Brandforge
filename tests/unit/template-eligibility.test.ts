import { describe, expect, it } from "vitest";

import { evaluateTemplateEligibility } from "@/lib/templates/template-eligibility";

describe("template eligibility", () => {
  const transformationRules = {
    businessModels: ["ecommerce", "local_service", "health_wellness"] as const,
    excludedBusinessModels: ["saas", "professional_service"] as const,
    requiredCharacteristics: ["visual_transformation"] as const,
    supportedPillars: ["proof", "transformation"],
    requiredEvidenceTypes: ["business_result"] as const,
    requiresAssetPermission: true,
    autopilotEligible: false,
    requiresManualApprovalWhenAutopilot: true,
  };

  it("permits an evidence-backed, suitable business in manual flow", () => {
    expect(
      evaluateTemplateEligibility(transformationRules, {
        businessModel: "health_wellness",
        characteristics: ["visual_transformation"],
        contentPillar: "proof",
        evidenceTypes: ["business_result"],
        assetPermissionConfirmed: true,
        autopilot: false,
      }),
    ).toEqual({ eligible: true, reasonCodes: [] });
  });

  it("blocks SaaS autopilot use without proof and permission", () => {
    expect(
      evaluateTemplateEligibility(transformationRules, {
        businessModel: "saas",
        characteristics: [],
        contentPillar: "feature",
        evidenceTypes: [],
        assetPermissionConfirmed: false,
        autopilot: true,
      }).reasonCodes,
    ).toEqual(
      expect.arrayContaining([
        "BUSINESS_MODEL_UNSUPPORTED",
        "BUSINESS_MODEL_EXCLUDED",
        "CHARACTERISTIC_REQUIRED",
        "CONTENT_PILLAR_UNSUPPORTED",
        "EVIDENCE_REQUIRED",
        "ASSET_PERMISSION_REQUIRED",
        "AUTOPILOT_DISABLED",
        "MANUAL_APPROVAL_REQUIRED",
      ]),
    );
  });
});
