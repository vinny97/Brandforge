import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const generation = readFileSync(
  resolve(process.cwd(), "lib/creatives/generation-service.ts"),
  "utf8",
);
const migration = readFileSync(
  resolve(
    process.cwd(),
    "supabase/migrations/202607310005_enable_creative_strategy_production.sql",
  ),
  "utf8",
);
const triggerConfig = readFileSync(
  resolve(process.cwd(), "trigger.config.ts"),
  "utf8",
);

describe("creative strategy production wiring", () => {
  it("uses persisted workspace strategy settings in the main generation path", () => {
    expect(generation).toContain("creative_strategy_enabled");
    expect(generation).toContain("generateAndPersistCreativeStrategy");
    expect(generation).not.toContain("generateShadowCreativeStrategy");
  });

  it("routes structured and AI visuals through production implementations", () => {
    expect(generation).toContain("renderStructuredVisual");
    expect(generation).toContain("generateProductionImage");
    expect(generation).toContain("resolveProductionImageProviderChain");
    expect(generation).toContain("new SharpSvgTemplateRendererV2().render");
    expect(generation).toContain("forceApproval:");
  });

  it("keeps Autopilot deterministic when its slot disables AI visuals", () => {
    expect(generation).toContain("aiBackgroundDisallowed");
    expect(generation).toContain("new AssetSelectionService().select");
    expect(generation).toContain("!aiBackgroundDisallowed &&");
    expect(generation).toContain(
      'sourceSelection: { type: "deterministic_html" }',
    );
  });

  it("allows a zero-cost structured fallback without requiring a generated background", () => {
    expect(generation).toContain('project.creative_type === "IMAGE_POST"');
    expect(generation).toContain("loadStructuredBackgroundAsset");
    expect(generation).toContain("generateAndStoreSupportingBackground");
    expect(generation).toContain(
      '["typography", "checklist", "process", "comparison"].includes',
    );
    expect(generation).toContain("structured_visual_with_background");
  });

  it("chooses and persists strategy before generating new copy", () => {
    const strategy = generation.indexOf(
      "const persistedStrategy = productionSettings.creative_strategy_enabled",
    );
    const copy = generation.indexOf(
      "brief = await providers.intelligence.generateCreativeBrief",
    );
    expect(strategy).toBeGreaterThan(-1);
    expect(copy).toBeGreaterThan(strategy);
    expect(generation).toContain("copyInstructionsForStrategy");
  });

  it("routes production source choice through the shared resolver behind a rollback flag", () => {
    const resolver = generation.indexOf("resolveCreativeSources({");
    const template = generation.indexOf("selectTemplate(templates", resolver);
    expect(resolver).toBeGreaterThan(-1);
    expect(template).toBeGreaterThan(resolver);
    expect(generation).toContain("isCreativeSourceResolverProductionEnabled()");
    expect(generation).toContain('"SHARED_SOURCE_RESOLVER"');
    expect(generation).toContain("sourceResolutionRenderMetadata");
  });

  it("enables strategy-first generation for existing and new workspaces", () => {
    expect(migration).toContain(
      "alter column creative_strategy_enabled set default true",
    );
    expect(migration).toContain("update public.workspace_settings");
    expect(migration).toContain("ai_image_primary_provider = 'riverflow'");
  });

  it("packages Chromium for the opt-in internal HTML renderer", () => {
    expect(triggerConfig).toContain(
      'playwright({ browsers: ["chromium"], headless: true })',
    );
    expect(triggerConfig).toContain(
      "@fontsource-variable/playfair-display@5.3.0",
    );
    expect(generation).toContain("isLayeredHtmlRendererEnabled()");
    expect(generation).toContain("renderLayeredHtmlProductionCreative");
    expect(generation).toContain(
      'project.output_format === "INSTAGRAM_PORTRAIT"',
    );
    expect(generation).toContain('imageProvider = "brandforge-layered-html"');
    expect(generation).toContain("detectedHeadingFont: brand.heading_font");
    expect(generation).toContain('visualSource: "ai_supporting_visual"');
    expect(generation).toContain('finishingLayer: "layered-html-v1"');
  });
});
