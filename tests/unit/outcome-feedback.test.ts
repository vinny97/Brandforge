import { describe, expect, it } from "vitest";
import { summarizeOutcomeFeedback } from "@/lib/content-intelligence/outcome-feedback";
import { createDeterministicCreativeStrategy } from "@/lib/creatives/strategy";

describe("content outcome feedback", () => {
  it("only learns from repeated, consistent customer-reported outcomes", () => {
    const summary = summarizeOutcomeFeedback([
      {
        outcome: "OUTPERFORMED",
        creative_format: "checklist",
        content_pillar: "education",
      },
      {
        outcome: "OUTPERFORMED",
        creative_format: "checklist",
        content_pillar: "education",
      },
      {
        outcome: "UNDERPERFORMED",
        creative_format: "process",
        content_pillar: "proof",
      },
    ]);

    expect(summary.preferredFormats).toEqual(["checklist"]);
    expect(summary.preferredPillars).toEqual(["education"]);
    expect(summary.guidance).toHaveLength(2);
  });

  it("does not turn one outcome into a recommendation", () => {
    expect(
      summarizeOutcomeFeedback([
        {
          outcome: "OUTPERFORMED",
          creative_format: "checklist",
          content_pillar: "education",
        },
      ]).guidance,
    ).toEqual([]);
  });

  it("uses a learned format only when the default would otherwise need an AI visual", () => {
    const strategy = createDeterministicCreativeStrategy({
      workspaceId: "workspace-1",
      brandId: "brand-1",
      platform: "INSTAGRAM",
      outputFormat: "INSTAGRAM_SQUARE",
      objective: "Start a conversation with our audience",
      audience: "Customers",
      brand: { name: "BrandForge" },
      evidenceSummary: {
        approvedAssetCount: 0,
        pageAwareAssetCount: 0,
        productsOrServices: [],
        sourceCount: 0,
        outcomeLearning: {
          reportedCount: 2,
          guidance: [
            "Repeated customer-reported post outcomes also informed this recommendation.",
          ],
          preferredFormats: ["checklist"],
          preferredPillars: ["education"],
        },
      },
      availableAssets: {
        totalApprovedAssets: 0,
        byType: {},
        strongCandidates: [],
      },
      recentFormats: [],
      aiVisualPolicy: {
        mode: "supporting_visuals_only",
        supportingVisualsEnabled: true,
        autopilotAllowed: false,
      },
    });

    expect(strategy.creativeFormat).toBe("checklist");
    expect(strategy.contentPillar).toBe("education");
    expect(strategy.formatReasoning).toContain(
      "customer-reported post outcomes",
    );
  });
});
