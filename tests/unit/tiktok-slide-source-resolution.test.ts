import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { CreativeSourceCandidate } from "@/lib/creatives/sources";
import { createTikTokSlideshowStrategy } from "@/lib/creatives/tiktok-slideshow/generate-strategy";
import { mapTikTokSlideToCreativeStrategy } from "@/lib/creatives/tiktok-slideshow/map-slide-strategy";
import { resolveTikTokSlideshowSlideSources } from "@/lib/creatives/tiktok-slideshow/resolve-slide-sources";
import { applyTikTokSlideSourceMixPenalties } from "@/lib/creatives/tiktok-slideshow/source-mix-policy";

const production = readFileSync(
  "lib/creatives/tiktok-slideshow/produce-slide-sources.ts",
  "utf8",
);
const aiGeneration = readFileSync(
  "lib/creatives/tiktok-slideshow/generate-ai-slide-source.ts",
  "utf8",
);
const migration = readFileSync(
  "supabase/migrations/202608010007_tiktok_slide_source_provenance.sql",
  "utf8",
);

function candidate(
  type: CreativeSourceCandidate["type"],
  id?: string,
): CreativeSourceCandidate {
  return {
    type,
    id,
    relevance: 0.95,
    quality: 0.95,
    formatFit: 0.95,
    aspectRatioFit: 0.95,
    evidenceFit: type === "ai_supporting_visual" ? 0.1 : 0.95,
    freshness: 0.95,
    brandFit: 0.95,
  };
}

describe("TikTok per-slide source resolution", () => {
  const strategy = createTikTokSlideshowStrategy({
    brandName: "BrandForge",
    objective: "Show the transformation",
    hasBeforeAfterEvidence: true,
  });

  it("maps proof slides to source-required strategies that prohibit AI", () => {
    const proof = strategy.slides.find((slide) => slide.role === "proof")!;
    const mapped = mapTikTokSlideToCreativeStrategy({
      slideshow: strategy,
      slide: proof,
    });
    expect(mapped.requiredEvidence[0]).toMatchObject({
      type: "business_result",
      sourceRequired: true,
    });
    expect(mapped.aiGeneration.allowed).toBe(false);
    expect(mapped.fallbackFormats).not.toContain("typography");
  });

  it("requires user input instead of selecting Riverflow for a proof slide", () => {
    const proof = strategy.slides.find((slide) => slide.role === "proof")!;
    const candidatesBySlide = strategy.slides.map(() => [
      candidate("ai_supporting_visual"),
    ]);
    const result = resolveTikTokSlideshowSlideSources({
      strategy,
      candidatesBySlide,
      onlySlideIndex: proof.index,
    }).find((item) => item.slideIndex === proof.index)!;
    expect(result.resolution.selectedSources).toEqual([]);
    expect(result.resolution.requiresUserInput).toBe(true);
  });

  it("penalises repeated assets and repeated AI compositions", () => {
    const [penalised] = applyTikTokSlideSourceMixPenalties({
      candidates: [
        {
          ...candidate("brand_asset", "asset-1"),
          metadata: { compositionKey: "same-composition" },
        },
      ],
      existing: [
        {
          sourceId: "asset-1",
          sourceType: "brand_asset",
          compositionKey: "same-composition",
        },
      ],
    });
    expect(penalised.relevance).toBeLessThan(0.6);
    expect(penalised.brandFit).toBeLessThan(0.8);
    expect(penalised.metadata?.slideshowMixPenalty).toMatchObject({
      sameAssetUses: 1,
      sameCompositionUses: 1,
    });
  });

  it("uses the shared resolver, router, audits and per-slide provenance in production", () => {
    expect(production).toContain("resolveTikTokSlideshowSlideSources");
    expect(production).toContain("persistCreativeSourceResolution");
    expect(production).toContain("slideshowSlideId: row.id");
    expect(production).toContain("regenerateTikTokSlideshowSlideSource");
    expect(aiGeneration).toContain("generateProductionImage({");
    expect(aiGeneration).toContain("createRiverflowProductionAdapter");
    expect(aiGeneration).toContain("createOpenAiProductionAdapter");
    expect(aiGeneration).toContain("slideshowSourceIdempotencyKey");
    expect(migration).toContain(
      "creative_source_selections_slideshow_slide_id_fkey",
    );
    expect(migration).toContain(
      "creative_source_selection_slide_tenant_mismatch",
    );
  });
});
