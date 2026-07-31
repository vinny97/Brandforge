import { describe, expect, it } from "vitest";
import { createDeterministicCreativeStrategy } from "@/lib/creatives/strategy";
import { resolveCreativeSource } from "@/lib/creatives/sources";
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
});
