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

  it("uses a confirmed SaaS model to prioritise a real product screenshot", () => {
    const strategy = createDeterministicCreativeStrategy({
      ...input,
      objective: "Demonstrate our campaign analytics feature",
      businessClassification: {
        businessModel: "saas",
        industry: "marketing software",
        characteristics: ["business_to_business", "online"],
        customerConfirmed: true,
      },
      availableAssets: {
        totalApprovedAssets: 1,
        byType: { SCREENSHOT: 1 },
        strongCandidates: [
          {
            id: "signal-dashboard",
            type: "SCREENSHOT",
            description: "Signal campaign analytics dashboard",
            width: 1600,
            height: 900,
            qualityScore: 1,
            relevanceTags: ["signal", "analytics"],
            recentUsageCount: 0,
          },
        ],
      },
    });
    expect(strategy.creativeFormat).toBe("product_screenshot");
    expect(strategy.formatReasoning).toContain("saas model");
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

  it("downgrades an evidence-restricted AI visual subject instead of failing", () => {
    // "engage" goals default to ai_supporting_visual, but a restricted
    // subject (customer stories) must never be represented by an AI visual.
    const strategy = createDeterministicCreativeStrategy({
      ...input,
      objective: "Engage the community with a question",
      offer: "Share a customer story",
    });
    expect(strategy.creativeFormat).toBe("process");
    expect(strategy.aiGeneration.allowed).toBe(false);
    expect(canUseAiSupportingVisual(strategy)).toBe(false);
  });

  it("downgrades a factual subject from an AI visual instead of failing validation", () => {
    const strategy = createDeterministicCreativeStrategy({
      ...input,
      objective: "Engage the community with a question",
      offer: "Summer sale discount",
    });
    expect(strategy.creativeFormat).toBe("process");
    expect(strategy.aiGeneration.allowed).toBe(false);
    expect(evidenceRequirementForStrategy(strategy)).toBe(
      "brand_source_required",
    );
  });
});
