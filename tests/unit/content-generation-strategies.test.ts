import { describe, expect, it } from "vitest";

import {
  assignAssetsToConcept,
  buildCampaignSequence,
  buildCampaignVisualKit,
  buildDeferredAiMediaRequest,
  checkTemplateCompatibility,
  createConceptVariation,
  detectCampaignGoalKind,
  planAutopilotSlotConcepts,
  planCampaignItemConcept,
  planManualGeneration,
  remixAbstractConcept,
  scoreContentConcept,
  selectWinningConcept,
  shouldGenerateAiMedia,
} from "@/lib/content-generation";
import type { ContentConcept } from "@/lib/content-generation";

function baseConcept(
  overrides: Partial<ContentConcept> = {},
): ContentConcept {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    generationRequestId: "00000000-0000-4000-8000-000000000099",
    conceptType: "TEMPLATE_PRIMARY",
    title: "Concept",
    hook: "A clear hook",
    angle: "education",
    summary: "Useful summary",
    callToAction: "Learn more",
    platform: "INSTAGRAM",
    format: "IMAGE",
    mediaStrategy: "TEMPLATE",
    requiredAssetRoles: ["HERO_PRODUCT"],
    estimatedCostClass: "LOW",
    brandFitScore: 0.8,
    objectiveFitScore: 0.8,
    originalityScore: 0.8,
    assetFitScore: 0.8,
    platformFitScore: 0.9,
    campaignFitScore: 0.7,
    noveltyScore: 0.6,
    modeSpecificFitScore: 0.7,
    totalScore: 0.78,
    fitReasons: ["Fits your brand and audience"],
    status: "SCORED",
    visualBrief: {
      conceptId: "00000000-0000-4000-8000-000000000001",
      visualIdea: "Clean layout",
      subject: "Product",
      composition: "Centered",
      mood: "confident",
      customerAssetIds: [],
      mediaStrategy: "TEMPLATE",
      requiresAiGeneration: false,
    },
    createdAt: new Date().toISOString(),
    ...overrides,
  };
}

describe("shared content generation strategies", () => {
  it("plans manual create with one concept by default", () => {
    const plan = planManualGeneration({
      workspaceId: "00000000-0000-4000-8000-000000000010",
      brandId: "00000000-0000-4000-8000-000000000011",
      userId: "00000000-0000-4000-8000-000000000012",
      prompt: "Announce our new booking feature",
      approvedAssetCount: 2,
    });
    expect(plan.concepts).toHaveLength(1);
    expect(plan.selected?.status).toBe("SELECTED");
    expect(plan.request.requestedRenderCount).toBe(1);
    expect(plan.deferredAiMedia).toBe(true);
  });

  it("plans three meaningfully different concepts for compare mode", () => {
    const plan = planManualGeneration({
      workspaceId: "00000000-0000-4000-8000-000000000010",
      brandId: "00000000-0000-4000-8000-000000000011",
      userId: "00000000-0000-4000-8000-000000000012",
      prompt: "Explain our onboarding checklist",
      compareThreeConcepts: true,
      approvedAssetCount: 1,
      aiMediaAllowed: true,
    });
    expect(plan.concepts.length).toBe(3);
    const angles = new Set(plan.concepts.map((concept) => concept.angle));
    expect(angles.size).toBeGreaterThanOrEqual(2);
    const types = new Set(plan.concepts.map((concept) => concept.conceptType));
    expect(types.has("CREATIVE")).toBe(true);
    expect(types.has("TEMPLATE_PRIMARY")).toBe(true);
    expect(types.has("TEMPLATE_ALTERNATIVE")).toBe(true);
    expect(plan.request.requestedRenderCount).toBe(1);
  });

  it("defers AI media until concept selection", () => {
    expect(
      shouldGenerateAiMedia({
        mediaStrategy: "AI_GENERATED",
        conceptSelected: false,
        aiMediaAllowed: true,
        creditsAvailable: true,
      }),
    ).toBe(false);
    expect(
      shouldGenerateAiMedia({
        mediaStrategy: "AI_GENERATED",
        conceptSelected: true,
        aiMediaAllowed: true,
        creditsAvailable: true,
      }),
    ).toBe(true);
    expect(
      shouldGenerateAiMedia({
        mediaStrategy: "TEMPLATE",
        conceptSelected: true,
        aiMediaAllowed: true,
        creditsAvailable: true,
      }),
    ).toBe(false);
  });

  it("selects one autopilot winner from three concepts", () => {
    const plan = planAutopilotSlotConcepts({
      workspaceId: "00000000-0000-4000-8000-000000000010",
      brandId: "00000000-0000-4000-8000-000000000011",
      planId: "00000000-0000-4000-8000-000000000013",
      platform: "INSTAGRAM",
      objective: "Educate customers about setup",
      recentHooks: ["Old hook about shipping"],
    });
    expect(plan.considered.length).toBe(3);
    expect(plan.selected.status).toBe("SELECTED");
    expect(plan.request.requestedRenderCount).toBe(1);
    expect(plan.whyThisPost.toLowerCase()).toContain("three concepts");
  });

  it("builds connected campaign sequences by goal", () => {
    expect(detectCampaignGoalKind("Launch our new product")).toBe(
      "PRODUCT_LAUNCH",
    );
    const sequence = buildCampaignSequence({
      goal: "Launch our new product",
      productOrService: "Flow AI",
    });
    expect(sequence.length).toBeGreaterThanOrEqual(5);
    expect(sequence[0]?.stage).toBe("PROBLEM");
    expect(sequence.some((item) => item.stage === "OFFER")).toBe(true);
    const kit = buildCampaignVisualKit({ campaignId: "c1" });
    expect(kit.variationRules.length).toBeGreaterThan(0);
  });

  it("keeps campaign item concepts continuous with previous messages", () => {
    const sequence = buildCampaignSequence({ goal: "Promote our service" });
    const item = planCampaignItemConcept({
      workspaceId: "00000000-0000-4000-8000-000000000010",
      brandId: "00000000-0000-4000-8000-000000000011",
      campaignId: "00000000-0000-4000-8000-000000000014",
      stage: sequence[1]!,
      goal: "Promote our service",
      previousMessage: "We already covered the customer pain.",
      nextMessage: "Next we will show social proof.",
      productOrService: "Home care visits",
    });
    expect(item.selected.status).toBe("SELECTED");
    expect(item.request.mode).toBe("CAMPAIGN");
    expect(item.previousMessage).toContain("pain");
  });

  it("scores and selects the strongest concept", () => {
    const low = baseConcept({
      id: "00000000-0000-4000-8000-000000000021",
      totalScore: 0.2,
      status: "RANKED",
    });
    const high = baseConcept({
      id: "00000000-0000-4000-8000-000000000022",
      totalScore: 0.9,
      status: "RANKED",
    });
    const result = selectWinningConcept([low, high]);
    expect(result.selected.id).toBe(high.id);
    expect(result.rejected).toHaveLength(1);
  });

  it("penalises concepts that overlap recent hooks", () => {
    const scored = scoreContentConcept(
      {
        id: "00000000-0000-4000-8000-000000000031",
        generationRequestId: "00000000-0000-4000-8000-000000000099",
        conceptType: "TEMPLATE_PRIMARY",
        title: "Repeat",
        hook: "Shipping free this week only",
        angle: "offer",
        summary: "Talk about free shipping again",
        callToAction: "Shop now",
        platform: "INSTAGRAM",
        format: "IMAGE",
        mediaStrategy: "TEMPLATE",
        requiredAssetRoles: [],
        estimatedCostClass: "LOW",
        visualBrief: {
          conceptId: "00000000-0000-4000-8000-000000000031",
          visualIdea: "Offer",
          subject: "Shipping",
          composition: "Simple",
          mood: "urgent",
          customerAssetIds: [],
          mediaStrategy: "TEMPLATE",
          requiresAiGeneration: false,
        },
        createdAt: new Date().toISOString(),
      },
      {
        mode: "AUTOPILOT",
        brief: {
          brandId: "b",
          mode: "AUTOPILOT",
          objective: "Promote an offer",
          platform: "INSTAGRAM",
          format: "IMAGE",
          audience: "Shoppers",
          topic: "shipping",
          angle: "offer",
          preferredAssetIds: [],
          allowedMediaStrategies: ["TEMPLATE"],
          constraints: [],
        },
        recentHooks: ["Shipping free this week only for members"],
      },
    );
    expect(scored.originalityScore).toBeLessThan(0.7);
  });

  it("assigns asset slots and falls back when assets are missing", () => {
    const concept = baseConcept({
      requiredAssetRoles: ["HERO_PRODUCT", "LOGO"],
      mediaStrategy: "CUSTOMER_ASSET",
    });
    const withAssets = assignAssetsToConcept({
      concept,
      availableAssets: [
        {
          id: "a1",
          type: "PRODUCT_IMAGE",
          subjectTags: ["product", "hero"],
          isPreferred: true,
          source: "CUSTOMER_UPLOAD",
        },
      ],
      preferredAssetIds: ["a1"],
    });
    expect(withAssets.assignedAssetIds).toContain("a1");
    expect(withAssets.assignments.some((item) => item.assetRole === "LOGO")).toBe(
      true,
    );

    const missing = assignAssetsToConcept({
      concept,
      availableAssets: [],
    });
    expect(missing.mediaStrategy).toBe("TYPOGRAPHY_ONLY");
    expect(missing.requiresAiGeneration).toBe(false);
  });

  it("checks template compatibility against existing families", () => {
    const concept = baseConcept({
      templateFamily: "product-spotlight",
      requiredAssetRoles: ["HERO_PRODUCT"],
      assignedAssetIds: ["a1"],
    });
    const ranked = checkTemplateCompatibility({
      concept,
      templates: [
        {
          id: "t1",
          family: "product-spotlight",
          supportedFormats: ["IMAGE"],
          requiresAssets: true,
        },
        {
          id: "t2",
          family: "typography_insight",
          supportedFormats: ["IMAGE"],
          requiresAssets: false,
        },
      ],
    });
    expect(ranked[0]?.templateId).toBe("t1");
    expect(ranked[0]?.rejectionReasons).toEqual([]);
  });

  it("defers AI media requests until a concept is selected", () => {
    const selected = baseConcept({
      status: "SELECTED",
      mediaStrategy: "AI_GENERATED",
      visualBrief: {
        conceptId: "00000000-0000-4000-8000-000000000001",
        visualIdea: "Abstract supporting scene",
        subject: "Workflow",
        composition: "Soft light",
        mood: "calm",
        customerAssetIds: [],
        mediaStrategy: "AI_GENERATED",
        requiresAiGeneration: true,
        estimatedCost: 2,
      },
    });
    const request = buildDeferredAiMediaRequest({
      concept: selected,
      brandId: "00000000-0000-4000-8000-000000000011",
      aiMediaAllowed: true,
      creditsAvailable: true,
    });
    expect(request.status).toBe("PENDING");
    expect(
      buildDeferredAiMediaRequest({
        concept: { ...selected, status: "SCORED" },
        brandId: "00000000-0000-4000-8000-000000000011",
        aiMediaAllowed: true,
        creditsAvailable: true,
      }).status,
    ).toBe("SKIPPED");
  });

  it("supports controlled variations without full rebuild", () => {
    const source = baseConcept();
    const variation = createConceptVariation(source, {
      sourceConceptId: source.id,
      variationType: "CTA",
    });
    expect(variation.id).not.toBe(source.id);
    expect(variation.callToAction).not.toBe(source.callToAction);
    expect(variation.angle).toBe(source.angle);
  });

  it("remixes only abstract structures from brand concepts", () => {
    const base = baseConcept({ angle: "education" });
    const hookDonor = baseConcept({
      id: "00000000-0000-4000-8000-000000000041",
      hook: "A different educational hook",
    });
    const remixed = remixAbstractConcept({
      base,
      hookFrom: hookDonor,
      templateFamily: "educational-tip",
    });
    expect(remixed.hook).toBe(hookDonor.hook);
    expect(remixed.templateFamily).toBe("educational-tip");
    expect(remixed.visualBrief.customerAssetIds).toEqual(
      base.visualBrief.customerAssetIds,
    );
  });
});
