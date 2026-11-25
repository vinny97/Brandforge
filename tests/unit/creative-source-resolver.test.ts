import { describe, expect, it } from "vitest";
import { createDeterministicCreativeStrategy } from "@/lib/creatives/strategy";
import {
  resolveCreativeSource,
  resolveCreativeSources,
} from "@/lib/creatives/sources";
const strategy = createDeterministicCreativeStrategy({
  workspaceId: "w",
  brandId: "b",
  platform: "INSTAGRAM",
  outputFormat: "INSTAGRAM_SQUARE",
  objective: "Educate owners with a planning process",
  audience: "owners",
  brand: { name: "B" },
  availableAssets: { totalApprovedAssets: 0, byType: {}, strongCandidates: [] },
  recentFormats: [],
  aiVisualPolicy: {
    mode: "disabled",
    supportingVisualsEnabled: false,
    autopilotAllowed: false,
  },
});
describe("creative source resolver", () => {
  it("uses structured visuals before typography for an educational strategy", () => {
    const result = resolveCreativeSource({
      strategy,
      candidates: [
        {
          type: "structured_visual",
          relevance: 1,
          quality: 1,
          formatFit: 1,
          aspectRatioFit: 1,
          evidenceFit: 1,
          freshness: 1,
          brandFit: 1,
        },
      ],
    });
    expect(result.source?.type).toBe("structured_visual");
  });
  it("uses strategy fallback rather than typography when no source exists", () => {
    const result = resolveCreativeSource({ strategy, candidates: [] });
    expect(result.fallbackFormat).toBe("process");
  });

  it("returns ranked candidates and meaningful production rejections", () => {
    const resolution = resolveCreativeSources({
      strategy: { ...strategy, creativeFormat: "asset_led" },
      candidates: [
        {
          id: "blocked",
          type: "brand_asset",
          relevance: 1,
          quality: 1,
          formatFit: 1,
          aspectRatioFit: 1,
          evidenceFit: 1,
          freshness: 1,
          brandFit: 1,
          policyRejectionReason: "ASSET_DO_NOT_USE",
        },
        {
          id: "approved",
          type: "brand_asset",
          relevance: 0.9,
          quality: 0.9,
          formatFit: 1,
          aspectRatioFit: 1,
          evidenceFit: 1,
          freshness: 1,
          brandFit: 1,
        },
      ],
    });

    expect(resolution.selectedSources[0]?.id).toBe("approved");
    expect(resolution.rejectedCandidates).toContainEqual(
      expect.objectContaining({
        candidate: expect.objectContaining({ id: "blocked" }),
        reason: "policy_rejected",
      }),
    );
    expect(resolution.originalRequestedFormat).toBe("asset_led");
  });

  it("uses the safe typography fallback when an asset-led request has no approved image", () => {
    const resolution = resolveCreativeSources({
      strategy: { ...strategy, creativeFormat: "asset_led" },
      candidates: [
        {
          type: "typography",
          relevance: 1,
          quality: 1,
          formatFit: 1,
          aspectRatioFit: 1,
          evidenceFit: 1,
          freshness: 1,
          brandFit: 1,
        },
      ],
    });

    expect(resolution.selectedSources[0]?.type).toBe("typography");
    expect(resolution.requiresUserInput).toBe(false);
    expect(resolution.fallbackApplied).toBe(true);
  });
});
