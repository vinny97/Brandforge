import { describe, expect, it } from "vitest";

import {
  canUseAiSupportingVisual,
  createDeterministicCreativeStrategy,
  creativeStrategySchema,
  evidenceRequirementForStrategy,
  validateCreativeStrategy,
} from "@/lib/creatives/strategy";

const policy = {
  mode: "supporting_visuals_only" as const,
  supportingVisualsEnabled: true,
  autopilotAllowed: false,
};

const input = {
  workspaceId: "workspace-1",
  brandId: "brand-1",
  projectId: "project-1",
  platform: "INSTAGRAM" as const,
  outputFormat: "INSTAGRAM_SQUARE" as const,
  objective: "Educate people about planning a launch",
  audience: "Small business owners",
  brand: { name: "BrandForge" },
  availableAssets: { totalApprovedAssets: 0, byType: {}, strongCandidates: [] },
  recentFormats: [],
  aiVisualPolicy: policy,
};

describe("creative strategy foundation", () => {
  it("selects a deliberate structured format when no asset exists", () => {
    const strategy = createDeterministicCreativeStrategy(input);
    expect(strategy.creativeFormat).toBe("checklist");
    expect(strategy.creativeFormat).not.toBe("typography");
  });

  it("requires evidence for an offer instead of permitting an AI proof visual", () => {
    const strategy = createDeterministicCreativeStrategy({
      ...input,
      objective: "Promote our discounted annual offer",
      offer: "20% off annual plans",
    });
    expect(evidenceRequirementForStrategy(strategy)).toBe(
      "brand_source_required",
    );
    expect(strategy.aiGeneration.allowed).toBe(false);
  });

  it("rejects an AI visual that would represent a factual interface", () => {
    const candidate = {
      ...createDeterministicCreativeStrategy({
        ...input,
        objective: "Create a conceptual founder workflow scene",
      }),
      creativeFormat: "ai_supporting_visual" as const,
      visualConcept: "A realistic dashboard showing a revenue increase.",
      aiGeneration: {
        allowed: true,
        role: "supporting_scene" as const,
        restrictions: ["Do not fabricate facts."],
      },
      requiredEvidence: [],
      factualClaims: [],
    };
    expect(canUseAiSupportingVisual(candidate)).toBe(false);
    expect(() => validateCreativeStrategy(candidate, policy)).toThrow(
      /cannot represent factual evidence/i,
    );
  });

  it("enforces layout and AI-role invariants in the strict schema", () => {
    const strategy = createDeterministicCreativeStrategy(input);
    expect(
      creativeStrategySchema.safeParse({
        ...strategy,
        layoutRequirements: {
          ...strategy.layoutRequirements,
          assetCountMax: -1,
        },
      }).success,
    ).toBe(false);
  });

  it("requires a source for every factual claim", () => {
    const strategy = createDeterministicCreativeStrategy(input);
    expect(() =>
      validateCreativeStrategy(
        {
          ...strategy,
          factualClaims: ["A 42% increase"],
          requiredEvidence: [],
        },
        policy,
      ),
    ).toThrow(/factual claim/i);
  });
});
